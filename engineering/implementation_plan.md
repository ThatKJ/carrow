# Implementation Plan & Execution Log — Carrow

## Task Breakdown

| Phase | Task | Priority | Deps | Est. Effort | Deliverable | Acceptance Criteria | Risks |
|---|---|---|---|---|---|---|---|
| Research | Competitor matrix, pain, TAM/SAM/SOM, naming, failures, security | P0 | — | Done | `/research/*.md` (8 files) | All claims sourced or marked unknown | Reddit HTTP 403 block (disclosed) |
| Product | Strategy, PRD, journeys, features, design system, roadmap, pricing, GTM | P0 | Research | Done | `/product/*.md` (8 files) | Clear pilot vs post-pilot scope | Scope creep |
| Architecture | System, DB schema, API, security, AI pipeline, workflow, deploy | P0 | Product | Done | `/architecture/*.md` (7 files) | Postgres RLS + local SQLite parity | OCR handwriting limits |
| Foundation | Next.js + TS + Tailwind v4 + SQLite + Postgres migration + `.env.example` | P0 | Arch | 1 session | Working skeleton | `npm run build` clean | Node `node:sqlite` bundling |
| Security & Auth | `scrypt`, signed `HttpOnly` cookie, RBAC, `org_id` guard, hash-chained audit | P0 | Foundation | 1 session | `src/lib/auth.ts`, `audit.ts`, `security-scanner.ts` | Cross-tenant tests pass | Cookie flags in dev/prod |
| AI Pipeline | Real `pdftoppm` + `tesseract` TSV bbox + `tesseract_basic` vs `carrow_hybrid` | P0 | Foundation | 1 session | `src/lib/pipeline.ts` | Real bboxes & confidence on test scans | Slow large PDFs |
| Workflow Engine | Deterministic state machine, case linking, dedupe, TaskLinks, approvals, jobs | P0 | Pipeline | 1 session | `src/lib/workflow.ts`, API routes | Zero silent failures, idempotent | Fuzzy false-positive links |
| Frontend UI | Landing page, Inbox, Split-screen Document Viewer, Cases, Approvals, TaskLink portal, Audit, Analytics, Settings | P0 | API | 1–2 sessions | `src/app/**`, `src/components/**` | Zero mock buttons; clean Linear/Vercel UI | Overcrowded layouts |
| Testing & Bench | Automated unit/integration/security tests + labelled synthetic OCR benchmark | P0 | App | 1 session | `tests/`, `scripts/benchmark.mjs`, `benchmark_results.md` | All tests green; real numbers logged | No fabricated results |
| Launch Kit | Brand guide, website copy, demo script, pilot proposal, launch plan | P1 | Brand | Done | `/launch/*.md` (5 files) | Ready for review; nothing published externally | Needs legal review on policies |

## Implementation Log
- **2026-12-26 (Phase 1):** Completed deep research across 18+ incumbents/startups, verified `Carrow` brand via Verisign RDAP + WHOIS, authored all `/research/`, `/product/`, `/architecture/`, `/engineering/`, and `/launch/` docs.
- **Next:** Scaffold full-stack Next.js app in `/Users/kirtan/.gemini/antigravity/scratch/carrow`.
