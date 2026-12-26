# Launch Plan, Legal Drafts Checklist & Outreach Templates

> **Safety Gate:** All items below are **prepared drafts only**. Do **NOT** publish externally, buy domains, incur cloud spend, or contact prospects without explicit founder approval.

## 1. Pre-Launch Checklist
- [ ] Formal USPTO/EUIPO trademark clearance on **Carrow** (Class 9 / 42).
- [ ] Register approved domain (`carrow.io` / `usecarrow.com` / `getcarrow.com` — verify live at purchase).
- [ ] Legal review of **Privacy Policy Draft** (GDPR/CCPA disclosures, subprocessor list, retention windows) & **Terms of Service Draft** (limitation of liability, acceptable use, pilot SLA).
- [ ] Provision production Postgres + RLS, S3/R2 KMS storage, Docker worker, and Postmark/SES domain auth (SPF/DKIM/DMARC).
- [ ] Complete 3 controlled mid-market pilots before broad paid launch.

## 2. Product Hunt Launch Copy (Draft)
- **Name:** Carrow
- **Tagline:** Every document becomes a case. Every case gets closed.
- **Maker Comment:** Highlight why OCR is solved (\$1.50/1k pages) while *completing* messy correspondence across departments & external senders is still stuck in Outlook + Excel — show real bbox evidence, zero-login TaskLinks, prompt-injection quarantine, and hash-chained audit logs.

## 3. Show HN Title & Body (Draft)
- **Title:** `Show HN: Carrow – Local-first correspondence-to-case engine w/ TaskLinks and audit chain`
- Focus strictly on engineering choices: real `pdftoppm` + `tesseract` TSV bounding-box grounding, deterministic workflow state machine, prompt-injection quarantine boundary, SHA-256 hash-chained audit ledger, honest handwriting benchmarks (`tesseract_basic` vs `carrow_hybrid`), and why HumanLayer's shutdown motivated hosted external TaskLinks.

## 4. Founder Cold Outreach Template (LinkedIn / Email Draft)
> Subject: quick question about inbound PDFs / missing paperwork at {{Company}}
>
> Hi {{FirstName}} — noticed you're hiring for {{Role}} / running ops at {{Company}}. Teams managing high volumes of inbound notices and PDFs usually lose hours chasing missing pages by email and tracking deadlines in Excel.
>
> We built **Carrow** — it turns incoming scans/PDFs into linked cases with pixel-level proof, sends zero-login TaskLinks to outsiders for missing docs, and gates replies behind human approval. Zero ERP replacement needed.
>
> Happy to share a 3-minute walkthrough on synthetic data if useful — totally fine if not a priority right now.
