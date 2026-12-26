# Product Requirements Document (PRD) — Carrow v1

> **Version:** 1.0 · **Date:** December 26, 2026

## 1. Ideal Customer Profile (ICP)
- **Company size:** 50–1,000 employees (mid-market ops teams outgrowing Outlook + Excel, priced out of Hyperscience/OpenText/Iron Mountain).
- **Volume:** 500–25,000 inbound correspondence items/month (PDFs, scans, phone photos, handwritten letters, notices, invoices, amendments).
- **Pain trigger:** Missed SLA/notice deadlines, lost attachments between departments, repeated chasing of external senders for missing proof, audit anxiety.

## 2. Primary User Personas
1. **Operations Lead / VP Ops (Buyer):** Wants SLA visibility, overdue escalation, automation rate, and audit readiness.
2. **Intake Operator / Mailroom Coordinator:** Triages incoming inbox, checks low-confidence scans, links duplicates, assigns departments.
3. **Case Reviewer / Compliance Approver:** Verifies extracted evidence against original scans, handles flagged prompt-injections, approves outbound responses and consequential actions.
4. **External Counterparty (Zero-Login):** Tenant, vendor, claimant, broker, or attorney opening a **TaskLink** on mobile to upload missing proof or submit info.
5. **Workspace Admin / Owner:** Manages team invites, roles, retention policies, integrations, API keys, and audit-chain verification.

## 3. Functional Requirements (FR)

| ID | Requirement | Priority | Status in v1 App |
|---|---|---|---|
| **FR-1** | Email/password signup, login, logout, org creation, team invites, RBAC (`owner`, `admin`, `reviewer`, `operator`, `viewer`) | P0 | **Implemented** |
| **FR-2** | Strict multi-tenant `org_id` isolation across every API and document stream | P0 | **Implemented** |
| **FR-3** | Single & batch upload of PDF, PNG, JPG, WEBP, TXT, EML with magic-byte validation, 20MB cap, SHA-256 dedupe | P0 | **Implemented** |
| **FR-4** | Authenticated programmatic ingestion API (`POST /api/ingest`) | P1 | **Implemented** |
| **FR-5** | Real OCR + layout extraction (`tesseract` TSV w/ page & pixel bbox + word confidence + `pdftoppm` multi-page PDF rasterization) | P0 | **Implemented** |
| **FR-6** | Document classification, intent detection, language detection, sender/date/amount/reference/deadline extraction, missing-info & urgency scoring | P0 | **Implemented** |
| **FR-7** | Prompt-injection & sensitive-content scanner flagging untrusted docs before workflow actions | P0 | **Implemented** |
| **FR-8** | Auto case creation + fuzzy duplicate/related correspondence detection + manual link/merge | P0 | **Implemented** |
| **FR-9** | Split-screen Document Viewer showing actual scan image with interactive bounding-box overlays tied to extracted fields | P0 | **Implemented** |
| **FR-10** | Field correction & human verification (tracks `human_corrected` for extraction-error analytics) | P0 | **Implemented** |
| **FR-11** | Case timeline, department/owner assignment, SLA due date, priority, status transitions | P0 | **Implemented** |
| **FR-12** | AI workflow suggestions: next steps, missing-doc checklist, drafted clarification & response letters | P0 | **Implemented** |
| **FR-13** | Human Approval Centre for outbound responses, high-risk actions, and security-quarantined items | P0 | **Implemented** |
| **FR-14** | Secure zero-login **TaskLinks** (`/t/[token]`) — hashed token, expiry, revocation, file upload + message submit, mobile-friendly | P0 | **Implemented** |
| **FR-15** | SHA-256 hash-chained append-only Audit Ledger with live chain-integrity verification & CSV/JSON export | P0 | **Implemented** |
| **FR-16** | Live Analytics Dashboard computed strictly from real DB records (zero fake charts) | P0 | **Implemented** |
| **FR-17** | Configurable routing/confidence/retention rules + webhook/API-key settings + cloud-adapter readiness status | P1 | **Implemented** |

## 4. Non-Functional Requirements (NFR)
- **Honesty & Grounding:** Every extracted value stores source span, page, and bounding box when found; absent values remain `null` (never hallucinated).
- **Security:** `scrypt` hashed passwords, signed `HttpOnly` cookies, CSRF-safe `SameSite=Lax`, path-traversal-proof file storage outside `public/`, CSP/security headers.
- **Performance:** Local upload + OCR processing completes cleanly asynchronously/inline in <5s for typical 1–3 page docs; UI routes render <200ms on SQLite local.
- **Accessibility:** Keyboard-navigable review controls, proper focus rings, ARIA labels, semantic contrast ≥4.5:1.
- **Observability:** Structured JSON server logging (zero raw document text/PII dumped to logs), explicit job error states with retry.

## 5. Out-of-Scope / Clearly Labeled Integration Points
- Live SMTP/IMAP email forwarding daemon (requires customer credentials; documented cleanly in `/api/integrations` and `.env.example`).
- Live cloud VLM / Azure AI Document Intelligence calls (clean pluggable adapter present; reports **"Not configured — using local Carrow Hybrid engine"** when keys are absent).
