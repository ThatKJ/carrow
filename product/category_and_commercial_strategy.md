# Carrow — Category Strategy, Competitive Differentiation, Roadmap & Commercial Launch Plan

**Date:** December 2026 | **Branch:** `feat/enterprise-hardening-v2`
**Honesty Standard:** Zero fabricated demand, zero fake customer logos, zero unverified certifications. Pricing and WTP figures are explicitly marked as hypotheses to validate during the 14-day pilot.

---

## 1. Deep Competitive Matrix & 5 Specific Product Gaps

| Competitor | Workflow Solved | Where They Stop (Verified Gap) |
| :--- | :--- | :--- |
| **Yardi VendorShield** | Automated vendor COI tracking & screening inside Yardi Voyager/PayScan. | Locked into Yardi ecosystem; charges vendor fees / rigid portal rejections stall local contractors; ignores municipal citations, tenant disputes, lease addenda, and multi-doc contradictions. |
| **NetVendor (+ AppFolio)** | Multi-PMS vendor credentialing, COI screening, W-9/OFAC compliance. | Rigid vendor-portal "red tape" causes small tradespeople pushback; strictly vendor compliance — zero handling of non-vendor mail, municipal notices, or tenant/lease correspondence. |
| **M-Files / Hyland OnBase** | Enterprise ECM & metadata-driven case repositories. | Heavy IT setup, steep user shift from folders, thick-client lag (OnBase), no zero-login counterparty chase links. |
| **Reducto / Extend / Rossum / ABBYY / Hyperscience** | High-accuracy OCR, layout parsing, structured field extraction. | Stop at JSON/extraction; no case lifecycle, no external document chasing, no server-enforced closure approvals, no completion proof. |
| **FileInvite / Content Snare** | Zero-login magic-link client document collection checklists. | Built for outbound client onboarding/loans; no inbound mailroom OCR, no cross-document contradiction detection, no enterprise case approval gates. |
| **Appian / Pega / ServiceNow / Temporal** | Enterprise BPM / ITSM / code-first durable workflow engines. | Six-figure enterprise licensing + SI rollouts (Appian/Pega/ServiceNow) or zero built-in human UI (Temporal). |

### Five Specific Opportunities Where Carrow Creates a Better Experience
1. **Zero-Login, Zero-Fee External TaskLinks:** Vendors and tenants upload missing COIs/W-9s/addenda in 30 seconds without creating accounts or paying compliance-network fees (eliminating the #1 Yardi VendorShield / NetVendor contractor complaint).
2. **One Workspace Beyond Vendor COIs:** Handles municipal fire/code citations, lease amendments, tenant complaints, AND vendor COIs/invoices in one unified case engine.
3. **Cross-Document Contradiction Detection:** Automatically catches conflicting invoice amounts, deadlines, or reference numbers across multi-document threads before approval/payment.
4. **Server-Enforced Approval Gates + Cryptographic Closure Proof:** Prevents premature case closure via API/UI and exports a tamper-evident JSON dossier with SHA-256 hash-chain proof.
5. **5-Minute Adoption via Industry Workflow Packs:** One-click routing, SLA, and approval templates (`Commercial Property`, `Insurance TPA`, `Legal Ops`, `Procurement/AP`) on one universal core.

---

## 2. Category Definition & 5-Second Positioning

- **Primary Category:** **Correspondence Execution Platform**
- **5-Second Positioning Statement:**
  > *"Carrow turns incoming mail, PDFs, COIs, and notices into completed, auditable cases—chasing missing documents with zero-login links and closing every case with proof."*

---

## 3. Universal Core & Industry Expansion Ranking

All verticals run on the **same 12 universal primitives** (Inbox, Document Intelligence, Entity/Contradiction Resolution, Case Engine, Workflow Engine, Responsibility/SLA Engine, Zero-Login TaskLinks, Human Approvals, Escalations, Hash-Chained Audit Ledger, ROI Analytics, Integrations) customized via **Industry Workflow Packs** (`src/lib/workflow-packs.ts`):

| Rank | Industry Pack | Status | Primary Buyer | WTP Hypothesis (Monthly) |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Commercial & Mixed-Use Property Management** | **Implemented (Beachhead)** | VP Ops / Director of Property Mgmt | \$499–\$1,250 / org |
| **2** | **Insurance MGAs & TPAs** | **Pack Implemented (Next)** | Head of Claims Ops / COO | \$1,000–\$3,000 / org |
| **3** | **Corporate Legal & Compliance Ops** | **Pack Implemented** | General Counsel / VP Legal Ops | \$1,000–\$2,500 / org |
| **4** | **Procurement, Logistics & AP Exceptions** | **Pack Implemented** | Controller / VP Supply Chain | \$500–\$1,500 / org |
| 5 | Construction Subcontractor Compliance | Planned | Project Controls / Risk Dir | \$750–\$2,000 / org |
| 6 | Healthcare Admin (Prior Auth / Fax) | Deferred (HIPAA BAA req.) | VP Revenue Cycle | \$2,000–\$5,000 / org |

---

## 4. Ruthless Feature Prioritization (P0–P3)

- **P0 (Required for Secure & Reliable Pilot — IMPLEMENTED):**
  - Full PostgreSQL 17 runtime with `FORCE ROW LEVEL SECURITY` (`carrow_app` non-superuser role) & 0 production CVEs.
  - Atomic TaskLink & Approval transitions, server-enforced closure gate, private S3-compatible storage adapter, distributed rate limiting, hash-chained audit ledger.
- **P1 (High-Impact Commercial Differentiation — IMPLEMENTED IN PHASE 4):**
  - One-click **Industry Workflow Packs** (`POST /api/settings/packs`).
  - Linear-grade **`Cmd+K` Command Palette** + tenant-isolated global search (`GET /api/search`) + mobile-responsive drawer.
  - **Case Workspace AI Execution Assistant** ("Next Obvious Action", SLA risk escalation, explicit advisory vs. observed-fact separation).
  - **Measurable ROI & Department Bottleneck Analytics** with transparent configurable assumptions & printable ROI Report.
- **P2 (Important Post-Pilot Expansion — PLANNED):**
  - Native Microsoft 365 / Gmail OAuth mailbox sync, AppFolio / Yardi bi-directional entity sync, opt-in ZDR VLM provider for cursive handwriting, async Postgres retention-purge worker.
- **P3 (Interesting but Unnecessary — DEFERRED):**
  - Open-ended AI chat sidebars, custom visual BPMN drag-and-drop canvas, native mobile iOS/Android apps.

---

## 5. Product-Led Distribution (PLG) & Commercial Launch Strategy

- **Zero-Login Counterparty Virality (Privacy-Safe):** Every external vendor/tenant who uploads a COI via a Carrow TaskLink experiences a fast, branded, zero-login workflow (strictly zero customer data exposed; subtle *"Secured by Carrow"* trust footer).
- **Shareable Completion Proof & ROI Reports:** Property managers export hash-chained JSON case dossiers and printable ROI reports for asset owners/auditors—creating natural bottom-up pull across property ownership groups.
- **Pricing Hypotheses (To Validate in 14-Day Pilot):**
  - **Starter:** \$499/mo (up to 500 docs/mo, 10 seats, unlimited zero-login TaskLinks, 1 workflow pack)
  - **Growth:** \$1,250/mo (up to 2,500 docs/mo, 30 seats, custom SLAs, S3/API ingest, priority support)
  - **Enterprise:** Custom (dedicated VPC/Postgres, SSO/SAML, opt-in ZDR VLM, DPA/BAA)
- **Go-to-Market Sequence:**
  1. Execute live Docker Compose (Redis + MinIO + Postgres) smoke test on staging.
  2. Run 14-day controlled shadow pilot ([property_management_pilot_plan.md](file:///Users/kirtan/.gemini/antigravity/scratch/carrow/launch/property_management_pilot_plan.md)) with 2–3 mid-market commercial property management operators.
  3. Convert pilots meeting >=50% cycle-time reduction into first paid annual contracts and publish 1 anonymized ROI case study.
