# Carrow — Known Limitations & Remaining Production Gaps

**Updated:** December 2026 (`feat/enterprise-hardening-v2`)

1. **Full App-Route Cutover to Async PostgreSQL Pool:**
   - `src/lib/pg-adapter.ts` implements the real `pg.Pool` runtime adapter with transaction-scoped `SET LOCAL app.current_org_id`, and `tests/postgres_rls_live.test.mjs` verified all 14+ tables and `carrow_app` non-superuser RLS isolation live against PostgreSQL 17 (`6/6` passing).
   - However, existing synchronous Next.js route handlers (`src/app/api/**`) still invoke the synchronous `node:sqlite` helper (`src/lib/db.ts`) for local/demo execution. Migrating each route handler from sync `db.prepare()` to `await withTenantTransaction(user.orgId, ...)` is the final code step before multi-instance cloud production cutover.

2. **Redis Live Execution:**
   - The atomic Redis Lua sliding-window limiter (`src/lib/distributed-rate-limit.ts`) is implemented via `ioredis` and wired into `docker-compose.yml`, while the PostgreSQL distributed rate limiter (`rate_limit_hits` + `pg_advisory_xact_lock`) was verified live across 8 concurrent requests against PostgreSQL 17. Live `redis-server` execution was not run locally because `redis-server` and Docker daemon are not running on this host.

3. **S3 Storage Live Verification Scope:**
   - `S3ObjectStorageAdapter` (`@aws-sdk/client-s3` + SigV4 presigned URLs) was verified live against a real local HTTP S3-compatible test server (`tests/s3_and_rate_limit.test.mjs`). No paid AWS S3 / Cloudflare R2 bucket was provisioned without approval.

4. **OCR & Evaluation Scope:**
   - Benchmark results in `engineering/benchmark_results.md` are **Tier 1 Synthetic Corpus ONLY (26 Pillow-rendered documents)**. Tier 2 (public sample PDFs) and Tier 3 (redacted pilot customer scans) have **not yet been run**. Cursive handwriting still requires an opt-in VLM provider with customer DPA.

5. **External Connectors & Compliance:**
   - M365/Gmail OAuth mailbox sync and AppFolio/Yardi/Buildium PMS connectors remain planned (use `POST /api/ingest` and JSON proof exports in the interim).
   - Carrow holds **no** formal SOC 2, ISO 27001, HIPAA, or DPDP/GDPR certifications.
