# Product Strategy — Carrow

> **Version:** 1.0 · **Date:** December 26, 2026

## 1. Core Thesis
**Every document becomes an intelligent case. Every case gets completed — with proof.**

`Carrow` is not an OCR wrapper, not a physical mailroom BPO, and not a generic helpdesk. It is the **correspondence execution layer** for mid-market operations teams drowning in PDFs, scans, handwritten notices, invoices, contracts, and email attachments.

## 2. Strategic Pillars
1. **Evidence Over Magic:** Every extracted field links directly to its exact page and pixel bounding box inside the original scan. Unverified or low-confidence values are highlighted amber — never silently invented.
2. **Completion Over Extraction:** Extraction alone creates another inbox. `Carrow` creates or links a **Case**, assigns a department owner, starts the SLA clock, detects missing documents, chases outsiders via **zero-login TaskLinks**, and routes consequential actions through **human approval**.
3. **Zero-Login External Loop (`TaskLink`):** Real correspondence stalls between organizations that don't share Slack or logins. Every external chase sends a clean, expiring, revocable URL (`carrow.io/t/<token>`) that works effortlessly on a phone.
4. **Trust & Safety By Architecture:** Untrusted document text is isolated from action execution. Prompt-injection payloads trigger quarantine flags. Every approval, edit, submission, and closure appends to a **SHA-256 hash-chained audit ledger**.

## 3. Beachhead & Expansion
- **Beachhead (Months 1–12):** Mid-market commercial/residential **property management firms** (500–25,000 units) and **regional insurance MGAs/TPAs** — heavy inbound PDFs/letters/photos, strict notice/SLA deadlines, zero requirement for physical PO-box scanning hardware or HIPAA BAAs.
- **Expansion (Months 12–36):** Specialty 3PLs/freight claims desks, manufacturing quality/compliance correspondence, outsourced accounting firms, community banks/credit unions, legal ops.

## 4. Non-Goals (Explicitly Out of Scope for v1)
- Physical PO-box mail redirection / envelope opening warehouses.
- Replacing Salesforce, Zendesk, Yardi, or Guidewire as the system of record.
- Fully unsupervised auto-approval of payouts, claim denials, or legal responses.
- HIPAA-regulated clinical PHI workflows (requires BAAs & formal HIPAA program).
