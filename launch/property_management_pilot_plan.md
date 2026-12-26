# Carrow — 14-Day Controlled Customer Pilot Plan (Commercial Property Management)

**Target Segment:** 2–3 mid-market Commercial & Mixed-Use Property Management operators (10–100 properties, running AppFolio, Yardi Breeze/Voyager, or Buildium)
**Policy:** Do **not** contact prospective operators or ingest real customer correspondence until founder approval + signed pilot NDA/DPA are in place.

---

## 1. Ideal Customer Profile (ICP) & Buyer
- **Company:** Regional commercial / mixed-use property management firm with 10–100 buildings, 15–150 staff, and 50–300 active vendors/commercial tenants.
- **Buyer:** VP of Operations, Director of Property Management, or Managing Partner.
- **Daily Users:** Property Managers, Compliance/COI Coordinators, AP/Lease Operators.
- **Trigger Pain:** Manual tracking of expired vendor/tenant Certificates of Insurance (COIs), municipal fire/code citations, lease addenda, and off-portal paper/email correspondence that falls outside the core PMS ledger.

## 2. Pre-Pilot Discovery Interview Questions
1. Walk me through the last time a municipal notice or expired vendor COI arrived via physical mail or general inbox — how many people touched it before it was closed?
2. How many hours per week does your team spend chasing vendors or tenants for updated COIs, signed addenda, or missing repair documentation?
3. Have you ever missed a compliance deadline, paid a duplicate/conflicting vendor invoice, or dispatched an uninsured contractor because a document sat in someone's inbox?
4. When an owner or auditor asks "prove this violation or COI lapse was resolved on time," how long does it take to assemble the evidence packet?
5. What data-handling rules (e.g., no third-party AI training, tenant PII redaction, retention limits) must be met before you run a 14-day shadow pilot?

## 3. Baseline Manual Process & Metrics (Captured Day 0–2)
Before turning on Carrow, measure 1 week of historical or shadow volume:
- **Avg intake-to-assignment time** (minutes/hours from mail/email receipt to assigned owner)
- **Avg external chase cycle time** (days from requesting a renewed COI/document to receipt)
- **Manual touches per case** (emails, spreadsheets, manual PDF renaming)
- **Error / missed-conflict rate** (conflicting invoice amounts, expired COIs missed)
- **Audit assembly time** (minutes to compile proof of closure)

## 4. 14-Day Controlled Pilot Schedule
| Days | Milestone | Concrete Deliverable |
| :--- | :--- | :--- |
| **Days 1–2** | **Onboarding & Shadow Setup** | Provision dedicated tenant org (`local_only_extraction = 1` by default — zero external AI egress). Configure routing rules & SLA hours. Train 2–4 staff in 30 minutes. Start with **redacted/synthetic or NDA-covered shadow copies** alongside existing PMS (zero PMS replacement required). |
| **Days 3–7** | **Live Shadow Execution (Week 1)** | Route 30–100 real inbound COIs, municipal notices, lease addenda, and vendor invoices into Carrow. Issue zero-login **TaskLinks** to 5–15 vendors/tenants for missing docs. Reviewers verify bounding-box extractions and decide approvals. |
| **Day 7** | **Week 1 Review & Calibration** | Inspect human-correction rate, field precision/recall on *real pilot documents* (tracked separately from synthetic benchmarks), and vendor TaskLink completion rate. Tune org confidence threshold & routing rules. |
| **Days 8–12** | **Full Lifecycle Closure (Week 2)** | Close 15+ cases end-to-end through the server-enforced approval gate. Export hash-chained JSON closure proof packets for property owners/auditors. |
| **Days 13–14** | **Exit Review & Decision** | Compare Day 14 actuals against Day 0 baseline. Collect structured operator feedback and decide Convert to Paid vs. Iterate vs. Kill. |

## 5. Pilot Success & Exit Criteria
- **Convert to Paid Pilot / Annual Contract if:**
  - >= 50% reduction in intake-to-assignment & external chase cycle time, AND
  - >= 70% vendor/tenant completion rate on zero-login TaskLinks without phone follow-up, AND
  - >= 85% field-level precision on real redacted pilot documents after calibration, AND
  - Buyer confirms willingness to pay **\$499–\$1,250/month** (or equivalent per-property tier) to keep using Carrow.
- **Iterate if:** Extraction accuracy on real cursive/poor scans requires enabling an opt-in ZDR VLM provider (with explicit customer DPA).
- **Kill / Pivot if:** Operators ignore the Case Workspace and revert to email/spreadsheets within Week 2, or buyers refuse to pay beyond \$150/month.

## 6. Data-Handling & Privacy Requirements
- Local-only extraction enforced by default (`local_only_extraction = 1`); zero documents sent to external AI APIs without written DPA & explicit org opt-in.
- All documents stored in private tenant-scoped storage (`org_id/` prefix); strict PostgreSQL RLS (`carrow_app` role).
- Complete deletion & audit-verified purge (`runRetentionPurgeForOrg`) within 7 days of pilot exit if the customer declines to continue.
