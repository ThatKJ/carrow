# Carrow — Deployment, Operations, Backup & Rollback Guide

**Updated:** December 2026 (`feat/enterprise-hardening-v2`)
**Important:** Carrow has **not** been deployed to paid cloud infrastructure and holds **no** formal compliance certifications (SOC 2, ISO 27001, HIPAA, GDPR/DPDP). This guide documents the reproducible local production-like stack and operational procedures.

---

## 1. Local Production-Like Stack (Docker Compose)

Files: `Dockerfile`, `docker-compose.yml`, `.env.example`.

```bash
# 1. Generate a strong 32-byte hex session secret
export CARROW_SESSION_SECRET=$(openssl rand -hex 32)

# 2. Boot PostgreSQL 17 + Redis 7 + MinIO S3 + Carrow app
docker compose up --build
```

- **PostgreSQL 17** automatically initializes `migrations/001_postgres_rls.sql` and `migrations/002_distributed_rate_limit_and_retention.sql`.
- **Non-superuser role (`carrow_app`)**: Set password and connect the app strictly as `carrow_app` (`NOSUPERUSER NOBYPASSRLS`) so `FORCE ROW LEVEL SECURITY` cannot be bypassed.
- **Health Check:** `GET /api/health` reports active DB/storage/rate-limit backends and verifies `carrow_app` role status without exposing secrets.

## 2. Database Migration & Rollback Procedure

```bash
# Apply all pending SQL migrations idempotently (tracked in schema_migrations)
DATABASE_URL="postgres://carrow_admin:...@host:5432/carrow" pnpm migrate:pg
```

- **Pre-migration rule:** Take a logical backup (`pg_dump -Fc`) before any schema change.
- **Rollback:** Restore the pre-migration snapshot or run the explicit rollback block at the bottom of `migrations/001_postgres_rls.sql` (non-production only). Application container rollback is standard immutable-image redeploy to the previous Git SHA tag.

## 3. Backup & Restore Procedure

- **PostgreSQL:**
  - Backup: `pg_dump --format=custom --no-owner --file=carrow_$(date +%Y%m%d).dump "$DATABASE_ADMIN_URL"`
  - Restore test (quarterly drill): `pg_restore --clean --if-exists --dbname="$STAGING_DB_URL" carrow_YYYYMMDD.dump`
- **Object Storage (S3/R2/MinIO):** Enable bucket versioning + SSE-KMS/AES256 encryption + lifecycle deletion aligned with org retention windows.

## 4. Secret & Key Rotation

- **Session Secret (`CARROW_SESSION_SECRET`):** Rotate via secret manager and redeploy; active cookies are immediately invalidated and users re-authenticate cleanly.
- **Ingest API Keys (`crw_...`):** Issue replacement key with `expiresInDays` in Settings -> API Keys, update scanner/client, then revoke the old key (`DELETE /api/settings/api-keys?id=...`).
- **Database Credentials:** Rotate `carrow_app` password via `ALTER ROLE carrow_app WITH PASSWORD '...'`, update secret manager, rolling-restart app containers.

## 5. Operational Security & Dependency Hygiene

- **Structured Logging:** `src/lib/logger.ts` emits JSON logs and automatically redacts `password`, `token`, `secret`, `apiKey`, `authorization`, `cookie`, and `ocrText`.
- **Audit Export Verification:** `GET /api/audit` and `GET /api/audit/export` recompute the SHA-256 hash chain (`verifyAuditChain`) across every org event.
- **Retention Purge:** `src/lib/retention.ts` (`runRetentionPurgeForOrg`) deletes closed cases/documents and blobs older than `default_retention_days` and records a tamper-evident `retention.purge_executed` audit event.
- **Vulnerability Checks:** Run `pnpm audit --prod` in CI and before every release; pin and patch critical CVEs promptly.

## 6. Incident Response Runbook

1. **Detect:** Alert on `/api/health` degradation, 429 rate-limit spikes, quarantine surges, or audit-chain verification failure.
2. **Contain:** Revoke affected API keys/TaskLinks, rotate `CARROW_SESSION_SECRET`, isolate compromised tenant or subprocessor.
3. **Investigate:** Query append-only `audit_events` for affected `org_id` and time range.
4. **Notify:** Escalate to affected enterprise Data Fiduciary within contractual SLA (supporting GDPR <72h and India DPDP Rule 7 reporting obligations).
5. **Remediate:** Add regression test in `tests/`, patch, deploy, and archive post-mortem.
