# Carrow — Known Limitations & Staging Release Gate Status

**Updated:** December 2026 (`feat/enterprise-hardening-v2`, Phase 3 Cutover)

1. **Docker Compose, Live Redis 7 & Live MinIO Container Verification (Blocked Locally):**
   - `Dockerfile`, `docker-compose.yml`, and `migrations/001..003` are configured for PostgreSQL 17 + Redis 7 + MinIO + Carrow.
   - Because the local Docker Desktop daemon is stopped (`DOCKER_STOPPED`) and `redis-server` / `minio` are not installed natively on this host, **Docker Compose, live Redis 7, and live MinIO container execution were NOT run locally**.
   - What *was* verified live: PostgreSQL 17 (`carrow_app` non-superuser role, all 3 migrations, full HTTP app E2E + RLS + distributed PostgreSQL rate limiting), plus `@aws-sdk/client-s3` + SigV4 presigned URLs against a real local HTTP S3-compatible server.

2. **Remaining Direct SQLite Helpers:**
   - All **24 business API routes** now execute through the async `withOrgDb` / `withSystemDb` facade (`src/lib/runtime-db.ts`) and refuse silent SQLite fallback in `NODE_ENV=production` without `DATABASE_URL`.
   - Local dev/test SQLite helpers remain only in `src/lib/db.ts`, `src/lib/runtime-db.ts`, `src/app/api/health/route.ts` (dev fallback branch), `src/lib/retention.ts`, and sync unit-test helpers in `audit.ts`, `case-intelligence.ts`, and `state-machine.ts`.

3. **Evaluation Scope:**
   - Tier 1 Synthetic (26 docs) and Tier 2 Public-Domain (1 multi-page IRS Form W-9 PDF) are measured separately in `engineering/benchmark_results.md`.
   - Tier 3 Redacted Customer Pilot scans have **not yet been run**; cursive handwriting still requires an opt-in VLM provider with explicit customer DPA.

4. **External Connectors & Compliance:**
   - M365/Gmail OAuth mailbox sync and AppFolio/Yardi/Buildium PMS connectors remain planned.
   - Carrow holds **no** formal SOC 2, ISO 27001, HIPAA, or DPDP/GDPR certifications.
