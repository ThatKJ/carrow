-- =============================================================================
-- Migration: 002_distributed_rate_limit_and_retention.sql
-- Adds:
--   1. Distributed sliding-window rate-limit table (`rate_limit_hits`) so
--      multi-instance deployments enforce consistent limits even without Redis.
--   2. Retention purge execution log (`retention_purge_runs`) for auditable
--      data lifecycle management (DPDP / GDPR purpose limitation).
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  id BIGSERIAL PRIMARY KEY,
  bucket_key TEXT NOT NULL,
  hit_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_bucket_time
  ON rate_limit_hits(bucket_key, hit_at DESC);

CREATE TABLE IF NOT EXISTS retention_purge_runs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  retention_days INTEGER NOT NULL,
  purged_documents INTEGER NOT NULL DEFAULT 0,
  purged_blobs INTEGER NOT NULL DEFAULT 0,
  executed_by TEXT NOT NULL,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE retention_purge_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE retention_purge_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_retention_purge_runs ON retention_purge_runs;
CREATE POLICY tenant_isolation_retention_purge_runs ON retention_purge_runs
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON rate_limit_hits TO carrow_app;
GRANT USAGE, SELECT ON SEQUENCE rate_limit_hits_id_seq TO carrow_app;
GRANT SELECT, INSERT ON retention_purge_runs TO carrow_app;

COMMIT;
