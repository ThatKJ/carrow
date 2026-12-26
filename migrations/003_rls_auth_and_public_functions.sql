-- =============================================================================
-- Migration: 003_rls_auth_and_public_functions.sql
-- Narrow, single-row SECURITY DEFINER lookup functions so `carrow_app`
-- (NOSUPERUSER NOBYPASSRLS) can authenticate login, session cookies, API keys,
-- and public capability-hashed TaskLinks WITHOUT weakening FORCE ROW LEVEL SECURITY
-- on any tenant table.
-- =============================================================================

BEGIN;

-- 1. Login lookup by exact email (returns at most 1 row; never enumerates users)
CREATE OR REPLACE FUNCTION auth_lookup_user_by_email(p_email TEXT)
RETURNS TABLE (
  id TEXT,
  org_id TEXT,
  email TEXT,
  name TEXT,
  password_hash TEXT,
  role TEXT,
  org_name TEXT,
  org_slug TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.org_id, u.email, u.name, u.password_hash, u.role, o.name, o.slug
  FROM users u
  JOIN organisations o ON o.id = u.org_id
  WHERE u.email = lower(trim(p_email))
  LIMIT 1;
$$;

-- 2. Email existence check for signup uniqueness
CREATE OR REPLACE FUNCTION auth_email_exists(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM users WHERE email = lower(trim(p_email)));
$$;

-- 3. Session cookie verification lookup (strictly requires matching uid AND oid)
CREATE OR REPLACE FUNCTION auth_lookup_session_user(p_user_id TEXT, p_org_id TEXT)
RETURNS TABLE (
  id TEXT,
  org_id TEXT,
  email TEXT,
  name TEXT,
  role TEXT,
  org_name TEXT,
  org_slug TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.org_id, u.email, u.name, u.role, o.name, o.slug
  FROM users u
  JOIN organisations o ON o.id = u.org_id
  WHERE u.id = p_user_id AND u.org_id = p_org_id
  LIMIT 1;
$$;

-- 4. API key authentication by exact SHA-256 hash
CREATE OR REPLACE FUNCTION auth_lookup_api_key_by_hash(p_key_hash TEXT)
RETURNS TABLE (
  id TEXT,
  org_id TEXT,
  name TEXT,
  revoked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT k.id, k.org_id, k.name, k.revoked_at, k.expires_at
  FROM api_keys k
  WHERE k.key_hash = p_key_hash
  LIMIT 1;
$$;

-- 5. Public zero-login TaskLink lookup by exact SHA-256 token hash
CREATE OR REPLACE FUNCTION public_lookup_task_link_by_hash(p_token_hash TEXT)
RETURNS TABLE (
  id TEXT,
  org_id TEXT,
  case_id TEXT,
  title TEXT,
  instructions TEXT,
  recipient_name TEXT,
  requested_items_json TEXT,
  status TEXT,
  expires_at TIMESTAMPTZ,
  org_name TEXT,
  case_number TEXT,
  view_count INTEGER
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.org_id, t.case_id, t.title, t.instructions, t.recipient_name,
         t.requested_items_json::text, t.status, t.expires_at, o.name, c.case_number, t.view_count
  FROM task_links t
  JOIN organisations o ON o.id = t.org_id
  JOIN cases c ON c.id = t.case_id
  WHERE t.token_hash = p_token_hash
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth_lookup_user_by_email(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_email_exists(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_lookup_session_user(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_lookup_api_key_by_hash(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public_lookup_task_link_by_hash(TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION auth_lookup_user_by_email(TEXT) TO carrow_app;
GRANT EXECUTE ON FUNCTION auth_email_exists(TEXT) TO carrow_app;
GRANT EXECUTE ON FUNCTION auth_lookup_session_user(TEXT, TEXT) TO carrow_app;
GRANT EXECUTE ON FUNCTION auth_lookup_api_key_by_hash(TEXT) TO carrow_app;
GRANT EXECUTE ON FUNCTION public_lookup_task_link_by_hash(TEXT) TO carrow_app;

COMMIT;
