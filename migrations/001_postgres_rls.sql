-- =============================================================================
-- Carrow Production PostgreSQL 16+ Schema with Complete Row-Level Security (RLS)
-- Migration: 001_postgres_rls.sql
--
-- Covers ALL 14 domain tables with:
--   1. Foreign keys, CHECK constraints, and composite indexes
--   2. Native ENABLE + FORCE ROW LEVEL SECURITY on EVERY tenant-owned table
--   3. Both USING and WITH CHECK tenant policies (blocks cross-tenant reads & writes)
--   4. Non-superuser application role (`carrow_app`) so RLS is actually enforced
--   5. Append-only database trigger on `audit_events`
--
-- Usage in production:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_postgres_rls.sql
--   Application connects as `carrow_app` and executes per request/transaction:
--     SET LOCAL app.current_org_id = '<org_id>';
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Core Tenant & Identity Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS organisations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  domain TEXT,
  default_retention_days INTEGER NOT NULL DEFAULT 365 CHECK (default_retention_days BETWEEN 7 AND 3650),
  confidence_threshold NUMERIC(4,3) NOT NULL DEFAULT 0.720 CHECK (confidence_threshold BETWEEN 0.100 AND 0.999),
  local_only_extraction BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','reviewer','operator','viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS team_invites (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','reviewer','operator','viewer')),
  token_hash TEXT NOT NULL,
  invited_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked','expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT UNIQUE NOT NULL,
  scopes TEXT NOT NULL DEFAULT 'ingest',
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. Cases, Documents & Extraction Evidence Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_number TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','in_review','awaiting_external','awaiting_approval','resolved','closed')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high','critical')),
  department TEXT NOT NULL DEFAULT 'Operations',
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  sender_name TEXT,
  sender_email TEXT,
  reference_number TEXT,
  deadline_at TIMESTAMPTZ,
  missing_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  contradictions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  draft_response TEXT,
  completion_summary TEXT,
  possible_duplicate_of_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  UNIQUE(org_id, case_number)
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size > 0),
  sha256_hash TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'upload'
    CHECK (channel IN ('upload','batch','api','email','tasklink')),
  page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 1),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','processing','extracted','needs_review','verified','quarantined','failed')),
  duplicate_of_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  document_type TEXT,
  intent TEXT,
  language TEXT,
  urgency TEXT NOT NULL DEFAULT 'normal'
    CHECK (urgency IN ('low','normal','high','critical')),
  overall_confidence NUMERIC(4,3) NOT NULL DEFAULT 0,
  ocr_text TEXT,
  pipeline_version TEXT,
  processing_ms INTEGER DEFAULT 0,
  estimated_cost_usd NUMERIC(10,6) DEFAULT 0,
  security_flags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  quality_warnings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_pages (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL CHECK (page_number >= 1),
  image_storage_key TEXT,
  width_px INTEGER NOT NULL DEFAULT 1200,
  height_px INTEGER NOT NULL DEFAULT 1600,
  ocr_text TEXT,
  avg_confidence NUMERIC(4,3) NOT NULL DEFAULT 0,
  UNIQUE(document_id, page_number)
);

CREATE TABLE IF NOT EXISTS extracted_fields (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  field_label TEXT NOT NULL,
  field_value TEXT,
  normalized_value TEXT,
  confidence NUMERIC(4,3) NOT NULL DEFAULT 0,
  page_number INTEGER NOT NULL DEFAULT 1,
  bbox_json JSONB,
  source_span TEXT,
  extraction_method TEXT NOT NULL,
  human_corrected BOOLEAN NOT NULL DEFAULT FALSE,
  original_value TEXT,
  corrected_by TEXT,
  corrected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. Workflow, Approvals, TaskLinks, Routing, Jobs & Audit Ledger
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS case_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT,
  actor_user_id TEXT,
  actor_label TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_id TEXT REFERENCES cases(id) ON DELETE CASCADE,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  approval_type TEXT NOT NULL
    CHECK (approval_type IN ('outbound_response','high_risk_action','security_quarantine','case_closure')),
  title TEXT NOT NULL,
  proposed_payload TEXT,
  rationale TEXT,
  evidence_summary TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  requested_by TEXT NOT NULL,
  decided_by TEXT,
  decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS task_links (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  token_preview TEXT NOT NULL,
  title TEXT NOT NULL,
  instructions TEXT,
  recipient_name TEXT,
  recipient_email TEXT,
  requested_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','submitting','submitted','expired','revoked')),
  submission_note TEXT,
  submitted_document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  view_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS routing_rules (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  intent TEXT NOT NULL,
  department TEXT NOT NULL,
  default_sla_hours INTEGER NOT NULL DEFAULT 48 CHECK (default_sla_hours BETWEEN 1 AND 720),
  requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high','critical')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, intent)
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','running','completed','failed','dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_retry_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT UNIQUE NOT NULL,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  actor_user_id TEXT,
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. Indexes
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_users_org ON users(org_id);
CREATE INDEX IF NOT EXISTS idx_docs_org_created ON documents(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_docs_org_sha ON documents(org_id, sha256_hash);
CREATE INDEX IF NOT EXISTS idx_docs_case ON documents(org_id, case_id);
CREATE INDEX IF NOT EXISTS idx_pages_doc ON document_pages(org_id, document_id, page_number);
CREATE INDEX IF NOT EXISTS idx_fields_doc ON extracted_fields(org_id, document_id);
CREATE INDEX IF NOT EXISTS idx_cases_org_status ON cases(org_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cases_org_ref ON cases(org_id, UPPER(reference_number));
CREATE INDEX IF NOT EXISTS idx_events_case ON case_events(org_id, case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_approvals_org_case ON approvals(org_id, case_id, status);
CREATE INDEX IF NOT EXISTS idx_tasklinks_org_case ON task_links(org_id, case_id, status);
CREATE INDEX IF NOT EXISTS idx_jobs_org_status ON jobs(org_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_org_seq ON audit_events(org_id, seq ASC);

-- -----------------------------------------------------------------------------
-- 5. Complete Row-Level Security (RLS) on ALL Tenant-Owned Tables
-- -----------------------------------------------------------------------------

ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_organisations ON organisations;
CREATE POLICY tenant_isolation_organisations ON organisations
  USING (id = current_setting('app.current_org_id', true))
  WITH CHECK (id = current_setting('app.current_org_id', true));

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users',
    'team_invites',
    'api_keys',
    'cases',
    'documents',
    'document_pages',
    'extracted_fields',
    'case_events',
    'approvals',
    'task_links',
    'routing_rules',
    'jobs',
    'audit_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I;', t, t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I ' ||
      'USING (org_id = current_setting(''app.current_org_id'', true)) ' ||
      'WITH CHECK (org_id = current_setting(''app.current_org_id'', true));',
      t, t
    );
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Append-Only Audit Ledger Enforcement
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION deny_audit_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_immutable ON audit_events;
CREATE TRIGGER trg_audit_immutable
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION deny_audit_mutation();

-- -----------------------------------------------------------------------------
-- 7. Non-Superuser Runtime Role (`carrow_app`) — REQUIRED so RLS is enforced
-- -----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'carrow_app') THEN
    CREATE ROLE carrow_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO carrow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO carrow_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO carrow_app;
-- Explicitly revoke UPDATE/DELETE on audit_events even before trigger fires
REVOKE UPDATE, DELETE ON audit_events FROM carrow_app;

COMMIT;

-- =============================================================================
-- Rollback Procedure (destructive — run only in non-production or maintenance):
--   BEGIN;
--   DROP TABLE IF EXISTS
--     audit_events, jobs, routing_rules, task_links, approvals, case_events,
--     extracted_fields, document_pages, documents, cases, api_keys,
--     team_invites, users, organisations CASCADE;
--   DROP FUNCTION IF EXISTS deny_audit_mutation();
--   COMMIT;
-- =============================================================================
