# Product Roadmap — Phased Execution

## Phase 1: Must-Have for First Pilot (Completed in This Build)
- Multi-tenant auth (`scrypt` + signed HTTP-only cookies) + RBAC (`owner/admin/reviewer/operator/viewer`)
- Real multi-file intake (PDF, PNG, JPG, WEBP, TXT, EML) + SHA-256 dedupe + magic-byte checks
- Local real OCR/layout engine (`tesseract` TSV w/ bounding boxes + `pdftoppm` multi-page rasterization)
- Intent, language, sender, date, deadline, reference, amount extraction + missing-info detection + prompt-injection quarantine
- Case creation, fuzzy related-doc matching, department assignment, SLA tracking, timeline
- Split-screen Document Viewer with interactive bbox evidence highlights + field correction tracking
- Human Approval Centre (edit-before-approve, mandatory rejection reasons, security quarantine gate)
- Zero-login external **TaskLinks** (`/t/[token]`) with hashed tokens, expiry, revocation, file upload
- SHA-256 hash-chained immutable Audit Ledger + live integrity check + CSV/JSON export
- Live DB-computed Analytics Dashboard + Automation Rules + Scoped API Key ingest (`POST /api/ingest`)
- Labelled synthetic benchmark suite comparing Pipeline A vs. Pipeline B

## Phase 2: Important After First 3 Pilots (Months 2–4)
- Live IMAP/Microsoft Graph/Gmail shared-mailbox polling daemon (with DKIM/SPF outbound replies via customer domain)
- Production PostgreSQL + native Row-Level Security (RLS) + S3/R2 KMS-encrypted object storage + Temporal/BullMQ durable worker fleet
- Pluggable zero-data-retention cloud VLM / Azure AI Document Intelligence HTR tier for cursive handwriting & complex tables
- Slack / Microsoft Teams notification & 1-click approval cards
- Per-org custom extraction schemas & automated regression evals on corrected docs
- Webhook dispatch + Yardi / AppFolio / Guidewire / HubSpot / Salesforce connectors

## Phase 3: Long-Term Platform Capabilities (Months 5–18)
- **TaskLink Network:** Reusable verified sender/vendor profiles across organisations (zero repeat W-9/COI chasing)
- **SOC 2 Type I → Type II** independent audit + EU data residency cluster + VPC/Docker self-hosted deployment option
- **Multi-vertical playbook marketplace** (Property Ops, Insurance MGA/TPA, Logistics OS&D, Manufacturing CoA/e-Manifest, Finance/AP)
- **Self-improving org-specific routing** driven by logged human corrections & approval outcomes
