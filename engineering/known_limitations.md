# Carrow — Known Limitations & Remaining Production Gaps

**Updated:** December 2026 (`feat/enterprise-hardening-v2`)

Carrow is a working, security-hardened early-stage product. The following limitations are explicitly documented so prospective pilot customers and engineers have an accurate picture:

1. **Runtime Database Adapter (SQLite in Local Dev vs. PostgreSQL in Production):**
   - `migrations/001_postgres_rls.sql` defines the complete 14-table production PostgreSQL schema with `FORCE ROW LEVEL SECURITY` and a non-superuser `carrow_app` role.
   - However, the current application runtime (`src/lib/db.ts`) executes against `node:sqlite` (`DatabaseSync`). Before deploying to multi-instance cloud production, `src/lib/db.ts` must be swapped to a `pg` connection pool setting `SET LOCAL app.current_org_id` per transaction.
   - Live PostgreSQL RLS execution could not be run in this local environment because the Docker daemon is not running (`psql` client is installed, no local Postgres server active).

2. **Single-Instance In-Memory Rate Limiter:**
   - `src/lib/rate-limit.ts` enforces sliding-window limits on auth, uploads, ingest, and public TaskLinks in process memory. Multi-replica deployments must back this with Redis.

3. **OCR & Cursive Handwriting Accuracy (Local Tesseract Baseline):**
   - Local Tesseract (`carrow_hybrid` mode) runs with zero cloud egress and sub-200ms average latency on clean/rotated/noisy printed correspondence, achieving **95% docType/intent accuracy, 95.38% field precision, 92.54% field recall, and 100% prompt-injection recall** on the 20-document synthetic corpus (`engineering/benchmark_results.md`).
   - Freeform cursive handwriting and complex multi-column tables still require an opt-in VLM / Document AI provider (`src/lib/providers/index.ts` interface is ready; no live cloud API credentials are bundled).

4. **External Integrations (Honest Status):**
   - **Live today:** REST Ingest API (`POST /api/ingest`), Zero-Login External TaskLinks (`/t/[token]`), JSON Case Proof Export, CSV/JSON Audit Export.
   - **Interface-ready / Planned (not yet wired to live external accounts):** Signed outbound webhooks, Microsoft 365 / Gmail OAuth mailbox sync, AppFolio/Yardi/Buildium PMS connectors, S3/R2 object storage adapter, automated retention-purge cron.

5. **Compliance Certifications:**
   - Carrow does **not** hold SOC 2, ISO 27001, HIPAA BAA, or formal DPDP/GDPR certifications. Do not represent technical readiness as certification.

6. **Real-World Validation:**
   - All benchmark metrics are from a **labelled 20-document synthetic corpus** (`tests/corpus/`). Real customer pilot scans will exhibit higher variance and must be evaluated during a controlled pilot.
