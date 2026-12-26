# Carrow — Correspondence Execution Platform

> *Every document becomes a case. Every case gets closed — with proof.*

Carrow is a full-stack, local-first correspondence-to-case execution platform built after deep market research across digital mailroom, IDP, ECM, and AI agent platforms (December 2026).

## What Works End-to-End Right Now

- **Multi-tenant Auth & RBAC:** `scrypt` password hashing, HMAC-SHA256 signed `HttpOnly` session cookies, org creation, team invites, roles (`owner`, `admin`, `reviewer`, `operator`, `viewer`).
- **Document Intake:** Batch upload (PDF, PNG, JPG, WEBP, TXT, EML), magic-byte validation, 20 MB cap, private storage outside `public/`, SHA-256 duplicate detection, and programmatic `POST /api/ingest` with scoped Bearer API keys.
- **Real Local Document Intelligence:** `pdftoppm` multi-page PDF rasterization + `tesseract` TSV word-level OCR with **real pixel bounding boxes**, adaptive multi-PSM retry, language detection (`en/de/fr/es`), intent & urgency classification, missing-item detection, contradictory-amount alerts, and **prompt-injection quarantine**.
- **Split-Screen Verification UI:** Real scan pages with interactive SVG bounding-box overlays, field editing (tracks `human_corrected`), verification, reprocessing, and manual case linking.
- **Deterministic Case Engine:** Auto case creation, fuzzy reference matching, department/owner assignment, SLA deadlines, timeline notes, draft responses, closure summary, JSON dossier export.
- **Zero-Login External TaskLinks (`/t/[token]`):** Cryptographically random 256-bit tokens (hashed with SHA-256 at rest), expiring, revocable, mobile-friendly upload portal feeding straight back into the parent case.
- **Human Approval Centre:** Edit-before-approve outbound responses, mandatory rejection reasons, and strict `admin`/`owner`-only security quarantine clearance.
- **Tamper-Evident Audit Ledger:** Append-only SHA-256 hash-chained log with live **Verify Chain** check + CSV/JSON exports.
- **Live Analytics & Honest Adapter Status:** SQL-computed metrics (zero fake charts) + transparent readiness status for optional cloud OCR/VLM/email adapters.

## Quick Start (Local, Zero External Keys Required)

**Prerequisites:** Node.js 22+ (tested on `v26.5.0`), `pnpm`, `tesseract`, `pdftoppm` (`poppler`), and Python 3 + Pillow (for synthetic corpus generation).

```bash
cp .env.example .env.local
# Edit CARROW_SESSION_SECRET with a random 32-byte hex string

pnpm install
python3 scripts/generate_corpus.py
node --experimental-strip-types scripts/seed_runner.ts
pnpm dev
```

Open `http://localhost:3000` and sign in with the seeded **synthetic demo account**:
- Email: `maya@northshore-demo.local`
- Password: `CarrowDemo!2026`

## Automated Tests & Synthetic Benchmark

```bash
# Type-check
pnpm lint

# Security, auth, RBAC, prompt-injection, hash-chain & workflow tests
node --experimental-strip-types --test tests/security_and_pipeline.test.mjs

# Real OCR benchmark comparing tesseract_basic vs carrow_hybrid
node --experimental-strip-types scripts/benchmark.mjs
```

## Project Documentation

- `/research/` — Market research, 23-dim competitor matrix, customer pain, bottom-up TAM/SAM/SOM, opportunity scoring, 52-name brand research (RDAP-verified), 34-scenario failure analysis, security/compliance.
- `/product/` — Strategy, PRD, user journeys, feature specs, design system, roadmap, pricing, GTM.
- `/architecture/` — System, DB schema, API spec, security, AI pipeline, workflow engine, deployment (+ `migrations/001_postgres_rls.sql`).
- `/engineering/` — Implementation plan, testing strategy, **real** `benchmark_results.md`, honest `known_limitations.md`.
- `/launch/` — Brand guidelines, website copy, 5-min demo script, 30-day pilot proposal, launch checklist & drafts.

## Honest Status & Safety Notice

Carrow is currently **pre-SOC 2 Type II**. Use **synthetic data only** for demos. Live IMAP/SMTP email polling and cloud VLM/Azure HTR adapters are clean pluggable integration points that remain **inactive** until configured in `.env`.
