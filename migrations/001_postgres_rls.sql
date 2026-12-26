-- Production PostgreSQL 16+ Schema with Native Row-Level Security (RLS)
-- Note: Local dev runs identical domain tables on SQLite via node:sqlite.
-- Apply in production after provisioning managed Postgres.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS organisations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  domain TEXT,
  default_retention_days INTEGER NOT NULL DEFAULT 365,
  confidence_threshold NUMERIC(4,3) NOT NULL DEFAULT 0.720,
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

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_id TEXT,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'upload',
  page_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'queued',
  duplicate_of_id TEXT,
  document_type TEXT,
  intent TEXT,
  language TEXT,
  urgency TEXT NOT NULL DEFAULT 'normal',
  overall_confidence NUMERIC(4,3) NOT NULL DEFAULT 0,
  ocr_text TEXT,
  pipeline_version TEXT,
  processing_ms INTEGER,
  estimated_cost_usd NUMERIC(10,6) DEFAULT 0,
  security_flags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  case_number TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal',
  department TEXT NOT NULL DEFAULT 'Operations',
  owner_user_id TEXT REFERENCES users(id),
  sender_name TEXT,
  sender_email TEXT,
  reference_number TEXT,
  deadline_at TIMESTAMPTZ,
  missing_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  draft_response TEXT,
  completion_summary TEXT,
  possible_duplicate_of_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  UNIQUE(org_id, case_number)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  seq BIGSERIAL UNIQUE,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  actor_user_id TEXT,
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable & force tenant isolation via Row-Level Security
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','documents','cases','audit_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (org_id = current_setting(''app.current_org_id'', true));',
      t, t
    );
  END LOOP;
END $$;

-- Prevent UPDATE/DELETE tampering on audit_events
CREATE OR REPLACE FUNCTION deny_audit_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_immutable ON audit_events;
CREATE TRIGGER trg_audit_immutable
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION deny_audit_mutation();
