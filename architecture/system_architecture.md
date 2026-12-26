# System Architecture — Carrow

## 1. High-Level Architecture (Local Prototype vs. Production Target)

```mermaid
flowchart LR
    U["Internal Ops Team<br/>(Web App)"] --> API["Next.js App Router API<br/>(Auth + RBAC + org_id Guard)"]
    EXT["External Counterparty<br/>(Zero-Login Mobile TaskLink)"] --> API
    INT["External Systems<br/>(POST /api/ingest + API Key)"] --> API

    API --> VAL["Upload Validator<br/>(Magic Bytes, MIME, 20MB, SHA-256)"]
    VAL --> STORE["Object Storage<br/>(Local private dir / Prod S3+KMS)"]
    VAL --> DB["Relational DB<br/>(Local SQLite / Prod Postgres+RLS)"]

    API --> PIPE["Document Intelligence Engine<br/>(pdftoppm + Tesseract TSV + Hybrid Rules)"]
    PIPE --> SEC["Prompt-Injection & Anomaly Scanner"]
    SEC --> WF["Deterministic Workflow Engine<br/>(Case Linker, SLA, Missing Info, Approvals)"]
    WF --> DB
    WF --> LEDGER["Append-Only Hash-Chained<br/>Audit Ledger (SHA-256)"]
```

## 2. Technology Choices & Honest Trade-Offs

| Layer | Local Prototype Choice | Production Target | Why / Trade-Off |
|---|---|---|---|
| **Web + API** | **Next.js (App Router) + TypeScript** | Next.js on Vercel / Containers | Unified types, zero CORS hassle, fast SSR + route handlers; single deployable for small team |
| **Database** | **SQLite (`node:sqlite` built-in)** file-backed | **PostgreSQL 16+ with RLS** (`migrations/001_postgres_rls.sql`) | Zero Docker needed to run & verify locally in 10 seconds; clean SQL schema maps 1:1 to Postgres RLS |
| **Object Storage** | Private local dir (`.data/storage/<orgId>/<uuid>`) | **S3 / Cloudflare R2** (SSE-KMS, presigned URLs) | Never inside `public/`; streamed only through authenticated or TaskLink-scoped API endpoints |
| **OCR & Rasterization** | **Real local `pdftoppm` + `tesseract` TSV** (bbox + word conf) | Same + optional **pluggable Azure Doc Intelligence / Mistral OCR 4 / VLM ZDR** | Real pixels, real bounding boxes, zero API cost or PII leakage in local mode; handwriting upgrade path documented |
| **Queue / Async Jobs** | Persistent `jobs` table + idempotent in-process runner (retry + DLQ) | **Temporal / Trigger.dev / BullMQ + Redis** | Durable retries, exponential backoff, dead-letter queue semantics modeled in DB from Day 1 |
| **Auth** | `scrypt` + HMAC-SHA256 signed `HttpOnly` cookie | Same + SSO/SAML/SCIM (WorkOS) | Zero third-party auth lock-in; real cryptographic password hashing & timing-safe comparison |
| **Search** | SQLite FTS/LIKE scoped by `org_id` | Postgres `tsvector` + optional `pgvector` (only if semantic recall beats exact match) | Avoid premature vector-DB sprawl |
| **Deployment** | `npm run dev` / `npm run build && npm start` | Dockerized Node + `tesseract-ocr` + `poppler-utils` + managed Postgres + S3 | Clean 12-factor env configuration |

## 3. Non-Negotiable Architectural Rules
1. **Every document is untrusted data:** Never interpolated into privileged prompts, never permitted to trigger outbound actions or bypass approval gates.
2. **Evidence-first extraction:** Every extracted field links to `{ page, bbox: { x, y, w, h }, sourceSpan, confidence, method }`. Absent values stay `null`.
3. **Deterministic state machines:** Workflows advance through validated transitions, never arbitrary LLM strings.
4. **Zero silent failures:** Failed jobs record `error_message`, retry up to `max_attempts`, and move to `dead_letter` for operator visibility.
5. **Fail-closed tenancy:** Every query enforces `org_id = session.orgId` (and Postgres migration activates `FORCE ROW LEVEL SECURITY`).
