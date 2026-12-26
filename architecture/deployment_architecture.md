# Deployment Architecture — Carrow

## 1. Local Development (Zero External Dependencies)
- Node.js 22+ (tested on Node 26.5.0)
- Homebrew / apt system binaries: `tesseract` (`tesseract-ocr`) and `pdftoppm` (`poppler-utils`)
- File-backed SQLite at `.data/carrow.db` + private blobs at `.data/storage/`
- Single command startup: `npm install && npm run seed && npm run dev`

## 2. Production Target Architecture (Recommended Path)
- **Web / API Containers:** Docker image (`node:22-slim` + `tesseract-ocr` + `tesseract-ocr-eng` + `tesseract-ocr-deu` + `tesseract-ocr-fra` + `tesseract-ocr-spa` + `poppler-utils`) deployed on Fly.io, Render, ECS Fargate, or Cloud Run.
- **Database:** Managed PostgreSQL 16 (RDS / Supabase / Neon) applying `migrations/001_postgres_rls.sql` with **Row-Level Security** enabled and daily automated encrypted backups + PITR.
- **Object Storage:** Private S3 / Cloudflare R2 bucket with SSE-KMS encryption, versioning, and per-org lifecycle retention rules.
- **Background Workers:** Dedicated worker process consuming BullMQ/Redis or Temporal workflows so heavy PDF batches never block web request threads.
- **Email Ingestion:** Postmark Inbound / AWS SES / Microsoft Graph webhook posting raw MIME payloads into `POST /api/ingest`.
- **Observability:** OpenTelemetry traces, Sentry error tracking (with PII scrubbing enabled!), Prometheus/Grafana queue-depth & OCR-latency alerts.

## 3. Environment Separation & Secrets
- All secrets injected via runtime secret manager (never committed to git). See `.env.example` for full key inventory.
- **Zero deployment actions** (paid cloud provisioning, DNS purchase, public launch) are performed automatically without explicit user approval.
