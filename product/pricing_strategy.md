# Pricing Strategy — Carrow

> **Principle:** Simple, predictable, outcome-aligned pricing. **Never** meter every single word/token unpredictably (direct lesson from G2 complaints on Nanonets & UiPath AI Units, plus Product Hunt late-2026 agent reviews).

## Proposed Tiers *(Hypotheses to Validate in Paid Pilots)*

| Tier | Target Customer | Price | Included | Overages / Notes |
|---|---|---|---|---|
| **Starter** | Small ops team (5–25 users), single inbox | **\$499 / mo** (billed annually) | Up to 1,000 pages/mo · 5 seats · Unlimited TaskLinks · Full Audit Ledger | \$0.15/extra page (local/hybrid) |
| **Growth *(Core ICP)*** | Mid-market PM / MGA / TPA (50–300 emp) | **\$1,499 / mo** | Up to 5,000 pages/mo · 25 seats · Email-in + API ingest · Custom routing & SLA rules · Cloud HTR option | \$0.10/extra page |
| **Scale** | Multi-entity orgs, high-volume TPAs/3PLs | **\$3,500+ / mo** (custom annual) | 20,000+ pages/mo · Unlimited seats · SSO/SCIM · Regional residency · Dedicated onboarding | Negotiated volume band |

## Paid Pilot Structure (Low-Risk Entry)
- **30-Day Shadow/Controlled Pilot:** **\$1,500 flat** (100% credited toward annual plan if converted; full refund guarantee if team does not save ≥35% review/triage time or cut overdue SLAs vs. measured Week-0 baseline).

## Unit Economics Sanity Check
- Local OCR/rasterization infra cost: **<\$0.001/page** (compute only).
- Cloud HTR fallback (Azure Read / Google OCR / Mistral OCR 4, ~20–30% hard pages): **\$0.0015–\$0.005/page** (`[VERIFIED Dec 2026]`).
- Even with optional VLM second-pass on 25% of pages (~$0.015–$0.03/page), blended COGS per 5,000-page Growth org is **~\$25–\$60/month** against **\$1,499/month** revenue → **>85% gross margin potential** before support/onboarding.
