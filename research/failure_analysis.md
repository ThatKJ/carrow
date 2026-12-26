# Systematic Failure Analysis — 34 Scenarios & Existential Risks

> **Purpose:** Actively try to kill `Carrow` *before* spending months scaling it. Honest assessment — no softened conclusions.

---

## 1. Failure Register (34 Distinct Scenarios)

### A. Market Failures (8)

| # | Scenario | Prob | Sev | Early Warning Signal | Prevention | Mitigation | Recovery | Company-Killer? |
|---:|---|---|---|---|---|---|---|---|
| 1 | **Insufficient pain intensity** — teams complain mildly but tolerate Outlook + Excel | Med | Crit | <30% of interviewed ops leads share real stalled docs | Audit real backlogs *before* coding | Reposition onto high-penalty SLA/cash niches | Pivot wedge to warranty/claims recovery | **Yes** |
| 2 | **Existing software deemed "good enough"** (Zendesk/Salesforce/Yardi/OnBase) | Med | High | Prospects say "we already pay for X" | Integrate *around* incumbents; don't rip/replace | Sell strictly the messy-doc + TaskLink seam | Partner as intake plugin | Possibly |
| 3 | **OCR/IDP vendors add workflow/case features** (Reducto, Extend, Docsumo) | High | High | Reducto/Extend launch "Cases" or "Approval Links" | Own deep vertical schemas, TaskLinks & audit ledger | Move faster into vertical playbooks | Specialize in PM/MGA-TPA ops | **Yes** if horizontal |
| 4 | **ERP / vertical SaaS bundles correspondence cases for free** (Yardi, AppFolio, Guidewire) | Med | High | Incumbent roadmaps announce AI inbox triage | Stay cross-system & vendor-agnostic | Win multi-entity orgs spanning 3+ systems | Sell to underserved tiers / exit target | Possibly |
| 5 | **Buyers refuse "yet another platform/login"** | High | High | Low weekly active usage in pilots | Email-in forwarding + Slack/webhook alerts + zero-login TaskLinks | Embed 1-click actions in email/Slack | Operate headless via API | Possibly |
| 6 | **Enterprise procurement cycles exceed runway** | High | Crit | Pilots stall 4+ months in InfoSec/legal | Target 50–500 employee mid-market first | Start w/ SOC 2 readiness pack & synthetic sandbox | Offer paid concierge audit bridge | **Yes** |
| 7 | **Customer acquisition cost (CAC) exceeds LTV** | Med | High | Outbound reply rate <1%; ACV pushed <\$600/mo | Anchor pricing to FTE/SLA savings (\$1.2k–\$2.5k/mo) | Channel via TPAs, BPOs, PE roll-ups | Raise floor ACV / drop micro-SMBs | **Yes** |
| 8 | **Initial beachhead too small for VC scale** | Low | High | Max reachable US PM + MGA/TPA <5,000 buyers | Bottom-up check (\$214M US beachhead) | Pre-design multi-vertical case schema | Expand into logistics/mfg/finance | No (multi-vertical) |

### B. Technical Failures (10)

| # | Scenario | Prob | Sev | Early Warning Signal | Prevention | Mitigation | Recovery | Company-Killer? |
|---:|---|---|---|---|---|---|---|---|
| 9 | **Unreliable handwriting recognition** (cursive, smudged ink) | **High** | High | CER >25% on handwritten samples | Honest confidence scoring + never auto-guess | Force low-conf fields straight to HITL w/ zoomed crop | Pluggable HTR tier (Azure Read / Hyperscience / VLM) | **Yes** if marketed as magic |
| 10 | **Low-quality / skewed / dark phone scans** | High | Med | OCR word confidence <0.55 | Pre-processing (deskew, contrast, denoise, multi-PSM) | Quality score gate asking sender to re-snap via TaskLink | Manual transcription w/ side-by-side viewer | No |
| 11 | **Multilingual / mixed-language correspondence** | Med | Med | Wrong language code or garbled diacritics | Per-document language detection + multi-lang packs | Route non-supported scripts directly to review | Add language-specific cloud adapter | No |
| 12 | **Stamps, signatures & handwritten cross-outs confuse extraction** | High | Med | Extracted totals conflict w/ ink edits | Visual flagging of dense ink/annotation regions | Mandatory review banner when edits/stamps detected | VLM second-pass verification | No |
| 13 | **Unstructured correspondence w/ no reference number** | High | High | Low case-linking precision (<80%) | Fuzzy match on sender + date window + topic + entity IDs | Present "Possible Match" card instead of auto-merging | Unmerge/re-link button preserving audit history | No |
| 14 | **AI hallucinations invent dates, amounts, or deadlines** | Med | **Crit** | Field value absent from OCR/source text | **Strict evidence-grounding check**: every value must cite text span + page/bbox | Hard cap confidence if no source span match | Block auto-actions on ungrounded fields | **Yes** |
| 15 | **Duplicate uploads trigger duplicate outbound actions** | Med | High | Identical SHA-256 or near-dup text within 72h | SHA-256 content dedupe + idempotency keys on all jobs | Hold near-dups in review queue | Compensating notice + rollback log | No |
| 16 | **Downstream API / webhook integrations break silently** | Med | High | 4xx/5xx spikes or silent timeout | Idempotent retries + exponential backoff + DLQ | Pause case step & alert ops lead (never fake success) | Replay failed job from DLQ | No |
| 17 | **Model / OCR cost per doc exceeds gross margin** | Low | Med | COGS/page >\$0.05 on \$1/doc plans | Tiered routing (local OCR first → cheap VLM → strong LLM only on edge cases) | Per-org quotas + hard budget alerts | Reprice heavy-volume tiers | No |
| 18 | **Prompt injection / adversarial PDF alters case state** | Med | **Crit** | Regex/classifier flags override phrases in doc | **Untrusted-data boundary**: zero tool execution from raw doc text; policy gate | Quarantine doc w/ red Security Alert; require owner approval | Forensic audit export + rotate compromised links | **Yes** if exploited |

### C. Operational Failures (7)

| # | Scenario | Prob | Sev | Early Warning Signal | Prevention | Mitigation | Recovery | Company-Killer? |
|---:|---|---|---|---|---|---|---|---|
| 19 | **Employees distrust AI recommendations** | High | High | Override rate >60% after week 3 | Show exact cropped source evidence & rule reasoning | Start in Assist Mode (never auto-send) | Calibrate prompts/rules per org | Possibly |
| 20 | **Human review erases efficiency gains** | Med | **Crit** | Review rate stays >75% after 60 days | Measure minutes/case before & after; batch trivial confirmations | Progressive confidence thresholds per doc type | Narrow doc types to repeatable 80% | **Yes** |
| 21 | **Staff refuse to change existing habits** | High | Med | Docs keep getting forwarded to personal email | Mirror shared mailbox automatically | Run shadow-mode ingestion first | Concierge onboarding | No |
| 22 | **External recipients ignore TaskLinks (phishing fear)** | Med | High | <40% TaskLink open/completion rate | Branded custom domain + sender context + snippet of original doc + short expiry | Automated gentle reminder + phone/SMS fallback | Fall back to standard email reply | Possibly |
| 23 | **Email deliverability fails (SPF/DKIM/DMARC spam)** | Med | Med | Bounce/spam rate >2% | Domain auth + plain-text friendly templates | Send via customer's own domain/OAuth | Surface failed delivery immediately in case | No |
| 24 | **Unclear case ownership ("bystander effect")** | Med | Med | Unassigned cases >24h old | Mandatory default department owner per doc intent | Escalation rule to team lead at 50% SLA | SLA breach digest | No |
| 25 | **Workflow stuck in exception loops** | Low | Med | Case bounces between statuses >3× | Deterministic state machine w/ max retry & human escape hatch | Dead-letter review bucket | Manual state override w/ reason note | No |

### D. Security & Compliance Failures (5)

| # | Scenario | Prob | Sev | Early Warning Signal | Prevention | Mitigation | Recovery | Company-Killer? |
|---:|---|---|---|---|---|---|---|---|
| 26 | **Cross-tenant data leak (`org_id` missing in query)** | Low | **Crit** | Security audit/test fails | Mandatory `org_id` wrapper + Postgres RLS + automated cross-tenant tests | Fail closed (403/404) | Incident response + GDPR/breach notice | **Yes** |
| 27 | **Unauthorized person accesses leaked TaskLink URL** | Med | High | Multiple IPs/excess views on token | 256-bit random token (hashed at rest), short TTL, revoke button, view cap | Optional email/PIN step-up for sensitive docs | Revoke + reissue + audit review | **Yes** if mass |
| 28 | **Audit log tampering / repudiation** | Low | High | Hash-chain verification mismatch | Append-only DB table + SHA-256 `prev_hash -> entry_hash` chain | Periodic external anchor export | Legal forensic snapshot | High |
| 29 | **Retention / GDPR erasure violation** | Med | High | Expired docs still on disk past TTL | Per-org retention rules + automated purge job + tombstone audit entry | Export & purge workflow in Admin UI | Remediate & document DPO notice | No |
| 30 | **Regulated buyers block cloud LLM data processing** | High | High | InfoSec asks for zero-data-retention / regional hosting | Local OCR + EU/US region pinning + pluggable ZDR/self-hosted model option | Explicit per-org "Local-Only Extraction" switch | On-prem / VPC Docker bundle | Possibly |

### E. Business Failures (4)

| # | Scenario | Prob | Sev | Early Warning Signal | Prevention | Mitigation | Recovery | Company-Killer? |
|---:|---|---|---|---|---|---|---|---|
| 31 | **Pricing too low to cover onboarding & infra** | Med | Med | Gross margin <65% | Floor base fee \$999+/mo + volume tiers | Self-serve setup + templates | Migrate legacy pilots at renewal | No |
| 32 | **Custom consulting disguised as SaaS** | High | High | >20 hrs eng work per new customer | Opinionated schema + configurable YAML/JSON rules | Say no to bespoke ERP forks | Productize top 3 patterns | **Yes** |
| 33 | **Churn after initial backlog digitization** | Med | Med | Usage drops sharply in month 3 | Focus on *ongoing daily correspondence*, not one-time scanning | Tie deeply to weekly SLAs + TaskLinks | Annual contracts w/ QBR metrics | Possibly |
| 34 | **Competitor bundles correspondence triage for free** | Med | High | Bundled announcement from Microsoft/ServiceNow/Yardi | Build deep cross-system TaskLink network + verifiable audit moat | Focus on high-stakes exception & external chase | Vertical consolidation / exit | Possibly |

---

## 2. The Five Existential Risks

1. **IDP Consolidation (#3):** Reducto (\$108M), Extend (\$17M), or Docsumo move up-stack from extraction into case workflows before we establish vertical distribution.
2. **Handwriting + Review-Tax Collapse (#9, #20):** If real-world messy scans require so much human correction that total minutes/case *doesn't* drop ≥40%, ROI evaporates and customers churn in 60 days.
3. **Procurement Starvation (#6):** Regulated buyers love the demo, then drag InfoSec/DPA/SOC 2 review for 6+ months while a lean team runs out of cash.
4. **Hallucination / Prompt-Injection Liability (#14, #18):** One fabricated deadline, missed cancellation notice, or prompt-injected auto-approval destroys customer trust permanently.
5. **Consulting Trap (#32):** Saying "yes" to every customer's custom legacy ERP integration turns a product startup into an unscalable dev shop.

---

## 3. Reasons We Should **NOT** Build This Company

Be brutally honest with yourself before writing the next six months of your life into this:

1. **Enterprise buyers already have a crowded vendor list.** Iron Mountain, EXL, SPS Global, ABBYY, Hyperscience, Tungsten, OpenText, Hyland OnBase, Axon Ivy, Docsumo, Nanonets, Rossum, UiPath, Reducto, Extend, and Pulse are *all* competing somewhere in this stack. If your story sounds like "better OCR + dashboard," you will get crushed.
2. **Unconstrained handwriting is still hard.** On faded faxes, cursive doctor/tenant notes, and coffee-stained envelopes, local OCR (Tesseract) falls far short of human accuracy — meaning you either pay cloud VLM/HTR costs per page *and* still run human review, compressing early margins unless you handle confidence routing impeccably.
3. **Trust earns slowly in correspondence.** Incoming letters carry legal, financial, and personal liability. A 2-person startup without SOC 2 Type II will hear *"come back next year"* from banks, large insurers, and healthcare enterprises — forcing you into narrower, lower-barrier mid-market segments first.
4. **Workflow change is harder than AI.** Switching an ops team off a 10-year Outlook-and-Excel habit requires real onboarding energy, not just a slick UI.
5. **Compared to a hyper-narrow cash-recovery wedge** (like our earlier HVAC A2L warranty recovery finding), broad "correspondence intelligence" takes longer to prove obvious 5× ROI in week 1 — you **must** land in a single painful vertical beachhead (e.g., commercial PM notices/maintenance OR insurance MGA/TPA claims) to avoid boiling the ocean.

**Why Build Anyway (Condition):** Build `Carrow` *only* if you validate **≥40% time reduction or zero missed SLAs** with **3 mid-market design partners** inside 30 days using the *correspondence → TaskLink → approval → audit receipt* loop — never sell it as OCR.
