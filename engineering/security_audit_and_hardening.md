# Carrow — Security Audit, Hardening Register & Compliance Readiness

**Audit Date:** December 2026 | **Branch:** `feat/enterprise-hardening-v2`
**Honesty Standard:** Technical readiness is explicitly separated from formal third-party certification. Carrow does **not** currently hold SOC 2, ISO 27001, or GDPR/DPDP certifications.

---

## 1. Mandatory Part 5.1 Security & Reliability Audit Register

| # | Finding / Requirement | Severity | Affected Files | Implemented Fix | Regression Test / Verification |
| :-: | :--- | :---: | :--- | :--- | :--- |
| 1 | **Atomic public TaskLink submission** (race condition on concurrent POSTs) | Critical | `src/app/api/public/task-links/[token]/route.ts` | Atomic `withTransaction` claim (`SET status = 'submitting' WHERE id = ? AND status = 'active' AND expires_at > ?`, checking `changes === 1`) before upload; atomic finalization to `'submitted'`; rollback to `'active'` on validation error. | Verified in `tests/enterprise_hardening.test.mjs` ("atomic TaskLink claim allows strictly one winner"). |
| 2 | **Server-side case closure approval enforcement** | Critical | `src/lib/state-machine.ts`, `src/app/api/cases/[id]/route.ts` | `validateCaseClosure(orgId, caseId)` blocks `resolved`/`closed` (HTTP 409) if any quarantined doc exists, any pending approval exists, or a policy-required approval has not been approved. | Verified in `tests/enterprise_hardening.test.mjs`. |
| 3 | **Atomic approval decisions** (race condition) | Critical | `src/app/api/approvals/[id]/decide/route.ts` | Wrapped in `withTransaction` with conditional `UPDATE approvals ... WHERE id = ? AND org_id = ? AND status = 'pending'` checking `changes === 1`. | Verified in `tests/enterprise_hardening.test.mjs`. |
| 4 | **Fail-closed production session secret** | Critical | `src/lib/crypto-core.ts` | Throws in `NODE_ENV === 'production'` if `CARROW_SESSION_SECRET` is missing, `<32` chars, low entropy, or matches placeholder patterns (unless explicit `CARROW_ALLOW_EPHEMERAL_SECRET=1` is set for local smoke tests). | Verified in `tests/enterprise_hardening.test.mjs`. |
| 5 | **Complete PostgreSQL domain schema** | High | `migrations/001_postgres_rls.sql` | Upgraded from 5 tables to all **14 domain tables** with FKs, `CHECK` constraints, indexes, and rollback procedure. | Static verification in `tests/enterprise_hardening.test.mjs`. |
| 6 | **RLS on EVERY tenant-owned table** | Critical | `migrations/001_postgres_rls.sql` | `ENABLE` + `FORCE ROW LEVEL SECURITY` with both `USING` and `WITH CHECK` policies on `organisations` + all 13 `org_id`-scoped tables. | Static verification in `tests/enterprise_hardening.test.mjs`. |
| 7 | **Cross-tenant isolation tested on production PG role** | High | `migrations/001_postgres_rls.sql` | Added non-superuser `carrow_app` role (`NOSUPERUSER NOBYPASSRLS`) + explicit `REVOKE UPDATE, DELETE ON audit_events`. | **Live Postgres execution: NOT RUN** (local Docker daemon stopped; SQLite tenant isolation & static SQL checks passed). |
| 8 | **Pre-buffer upload & aggregate byte limits** | High | `src/lib/storage.ts`, `src/app/api/documents/route.ts`, `ingest/route.ts`, `public/task-links/[token]/route.ts` | `checkRequestByteLimit` enforces `25 MB` batch / `20 MB` file cap via `Content-Length` pre-check AND running byte sum before `arrayBuffer()`. | Verified in `tests/enterprise_hardening.test.mjs`. |
| 9 | **Rate limiting on auth, public links, uploads, ingest** | High | `src/lib/rate-limit.ts`, auth/documents/ingest/task-link routes | Sliding-window rate limiter returning HTTP `429` + `Retry-After` headers. (Note: in-memory; swap to Redis for multi-instance production.) | Verified in `tests/enterprise_hardening.test.mjs`. |
| 10 | **Case owner & deadline input/org validation** | High | `src/app/api/cases/[id]/route.ts` | Validates `ownerUserId` belongs to `user.orgId` (prevents cross-tenant assignment) and validates `deadlineAt` before `.toISOString()` (prevents 500 crash). | Code audited + typechecked + live API tested. |
| 11 | **Transactional multi-step DB operations** | High | `src/lib/db.ts`, `workflow.ts`, `cases/[id]`, `approvals/[id]/decide`, `signup`, `task-links`, `api-keys`, `documents/[id]` | Added `withTransaction` (`BEGIN IMMEDIATE` / `SAVEPOINT` / `COMMIT` / `ROLLBACK`) across all multi-step mutations. | Rollback atomicity verified in `tests/enterprise_hardening.test.mjs`. |
| 12 | **Mandatory audit events on critical transitions** | High | All state-mutating routes + `workflow.ts` | `recordAuditEvent` executes inside the same `withTransaction` block as the state change so audit entries cannot be silently omitted. | Hash chain + tamper detection verified in `tests/security_and_pipeline.test.mjs`. |
| 13 | **IDOR audit across all endpoints** | High | `src/app/api/cases/[id]/approvals/route.ts`, `settings/api-keys/route.ts`, `documents/[id]/file`, `pages/[page]` | Closed `documentId` cross-org reference in approval creation, verified `changes === 1` on API key revoke, and enforced org-prefix check on blob reads. | Verified in `tests/enterprise_hardening.test.mjs`. |
| 14 | **Public token / secret leak audit** | Medium | `task-links` routes, `api-keys` routes | Raw TaskLink tokens & API keys are hashed with SHA-256 before DB storage, returned once with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, and never logged in audit payloads. | Code audited across all routes. |
| 15 | **Revoked & expired API keys and TaskLinks** | High | `src/lib/auth.ts`, `public/task-links/[token]/route.ts` | `authenticateApiKey` rejects both `revoked_at` and `expires_at <= now`; TaskLink GET/POST rejects `revoked`, `expired`, and `expires_at <= now`. | Verified in `tests/enterprise_hardening.test.mjs`. |
| 16 | **Private tenant-scoped storage access** | High | `src/lib/storage.ts`, file/page routes | Added `readPrivateBlobForOrg(orgId, storageKey)` enforcing `${safeOrg}/` prefix match + path-traversal rejection + `0o600` file permissions. | Verified in `tests/enterprise_hardening.test.mjs`. |
| 17 | **Pipeline failure cleanup (no orphaned files)** | Medium | `src/lib/workflow.ts` | Tracks `savedPageKeys` and deletes rendered page blobs in `catch` if pipeline fails; records `dead_letter` job with `next_retry_at` and retry endpoint (`POST /api/settings/jobs/[id]/retry`). | Code audited + retry endpoint implemented. |
| 18 | **No secrets/DBs/private data in Git** | Critical | `.gitignore`, `.env.example` | `.data/`, `.env`, `.env.local` ignored; zero real customer documents or hardcoded secrets in repo. | Verified via `git status` and static check. |

---

## 2. Regulatory & Privacy Readiness (India DPDP Act 2023/2025 & International)

- **India Digital Personal Data Protection (DPDP) Act, 2023 & DPDP Rules (notified November 2025; full substantive enforcement deadline May 13, 2027):**
  - **Carrow's Role:** Primarily a **Data Processor** for enterprise customer correspondence (the customer is the Data Fiduciary), and a Data Fiduciary only for direct workspace user accounts.
  - **Technical Controls Ready:** Local-only extraction by default (`local_only_extraction = 1`, zero silent third-party AI egress), configurable per-org retention window (`default_retention_days`), RBAC, SHA-256 hash-chained audit logs, private tenant-scoped storage.
  - **Required Before Commercial Production in India / EU / US:**
    1. Automated scheduled retention-purge worker (currently retention days is stored as org policy; automated deletion cron is planned).
    2. Signed Data Processing Agreements (DPAs) with customers and any opt-in cloud subprocessors.
    3. Formal breach-notification runbook (<72h GDPR / immediate DPBI + Fiduciary escalation under DPDP Rule 7).
    4. Independent VAPT and SOC 2 Type I/II or ISO 27001 audit (NOT yet obtained).

---

## 3. Incident Response, Backup & Recovery (Operational Runbook)

- **Backup Strategy (Production Postgres + S3):** Automated daily encrypted Postgres snapshots + Point-in-Time Recovery (PITR) WAL archiving; S3 bucket versioning + SSE-KMS encryption; quarterly restore drills to isolated staging.
- **Incident Response Stages:** (1) Detect via audit chain verification / error spikes -> (2) Contain by revoking compromised API keys/sessions and rotating `CARROW_SESSION_SECRET` -> (3) Assess tenant scope via `audit_events` -> (4) Notify affected Data Fiduciary / customers per contractual SLA -> (5) Post-mortem and regression test.
- **Security Questionnaire Quick Facts (Honest Draft):**
  - *Encryption in transit:* TLS 1.3 via reverse proxy / managed hosting.
  - *Encryption at rest:* Managed Postgres disk encryption + S3 SSE-KMS (local dev uses `0o600` private filesystem).
  - *AI Data Training:* Never. Local Tesseract runs on-host with zero external API calls by default.
  - *Certifications:* None yet (pre-certification early-stage startup; architecture designed for SOC 2 Type II readiness).
