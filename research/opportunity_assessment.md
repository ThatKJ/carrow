# Opportunity Assessment — 10 Product Directions Compared

> **Research Date:** December 26, 2026

To test whether the original *"correspondence intelligence"* thesis is actually the best product, we evaluated **10 distinct product directions**, scored each out of **110 points** (10 points × 11 criteria).

| # | Product Direction | Pain (10) | Freq (10) | Alts (10) | Diff (10) | Tech (10) | Dist (10) | WTP (10) | Ret (10) | Exp (10) | Def (10) | Time to 1st (10) | **Total /110** |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **1** | **Correspondence-to-Case + External TaskLink Platform (`Carrow`)** | 9 | 9 | 7 | 9 | 8 | 8 | 9 | 9 | 9 | 8 | 8 | **93** |
| **2** | **Paper-to-Action Workflow Automation** (verticalized wedge) | 9 | 8 | 7 | 8 | 8 | 7 | 9 | 8 | 8 | 7 | 8 | **87** |
| **3** | **External Communication Coordination** (standalone `TaskLink` API) | 8 | 9 | 8 | 8 | 9 | 8 | 7 | 8 | 8 | 7 | 9 | **89** |
| **4** | **AI Obligation & Deadline Tracking** | 8 | 7 | 7 | 7 | 8 | 6 | 8 | 8 | 7 | 6 | 7 | **79** |
| **5** | **AI-Powered Complaint Resolution** | 8 | 8 | 5 | 6 | 8 | 6 | 8 | 8 | 7 | 6 | 7 | **77** |
| **6** | **Multi-Document Relationship Detection** | 7 | 7 | 6 | 7 | 7 | 5 | 6 | 7 | 8 | 7 | 6 | **73** |
| **7** | **Historical Correspondence Intelligence** (search/RAG archive) | 6 | 6 | 4 | 5 | 9 | 6 | 5 | 6 | 7 | 4 | 7 | **65** |
| **8** | **AI Case Lifecycle Management** (generic Zendesk/Salesforce clone) | 7 | 8 | 3 | 4 | 7 | 4 | 7 | 8 | 7 | 5 | 5 | **65** |
| **9** | **Autonomous Back-Office Correspondence Ops** (unsupervised auto-send) | 9 | 9 | 7 | 6 | 4 | 4 | 8 | 6 | 8 | 6 | 3 | **70** |
| **10** | **AI-Native Digital Mailroom** (scan + classify + forward) | 7 | 8 | 3 | 3 | 8 | 5 | 6 | 6 | 6 | 3 | 6 | **61** |

---

## Why the Winner Wins — And Why the Others Lose

### Why #1 (`Carrow`: Correspondence-to-Case + External TaskLink) Wins (93/110)
- **Combines the highest-ACV system of action (#1/2) with the viral zero-login external loop (#3).**
- Doesn't try to replace **Salesforce/Zendesk** for live chat, **Iron Mountain** for physical PO boxes, or **Reducto/Textract** for commodity parsing.
- Owns the exact broken seam: **unstructured inbound doc arrives → linked case created → missing proof requested via zero-login TaskLink → human approves consequential action → hash-chained completion receipt**.

### Why the Other 9 Lose
- **#10 AI-Native Digital Mailroom (61/110):** Dead-on-arrival positioning. Iron Mountain, EXL, SPS Global, ABBYY, Hyperscience, and Tungsten already own it; "digital mailroom" signals low-margin scanning/routing rather than case completion.
- **#8 Generic Case Management (65/110):** Brutally crowded (ServiceNow, Salesforce, Zendesk, Pega, Appian, Linear).
- **#7 Historical Correspondence RAG (65/110):** Classic "vitamin" search layer easily copied by OpenAI/Google/OpenText/Glean.
- **#9 Unsupervised Autonomous Auto-Send (70/110):** **Trust suicide in 2026.** Regulated mid-market buyers will *not* let an LLM send legally binding notices, approve payouts, or reject claims without explicit human authorization (`[VERIFIED via Product Hunt & r/AI_Agents critiques]`).
- **#6 Multi-Doc Linking (73/110) & #4 Obligation Tracking (79/110):** Great *features* inside `Carrow`, weak standalone budgets.
- **#5 Complaint Resolution (77/110):** Too narrow for non-consumer correspondence (supplier requests, notices, amendments, PODs, claims).
- **#3 Standalone `TaskLink` API (89/110):** Very strong runner-up (and embedded directly inside `Carrow`!), loses slightly on standalone ACV because a pure developer link API takes longer to command \$15K–\$30K/yr B2B budgets than an end-to-end correspondence-to-case app.
- **#2 Vertical Paper-to-Action (87/110):** How we *go to market* (property mgmt / MGA-TPA beachhead), rather than capping the platform architecture forever.

## Final Positioning
> **Category:** Correspondence Execution Platform (NOT "OCR" or "Digital Mailroom")  
> **Core Promise:** *"From messy correspondence to closed case."*  
> **Wedge:** Mid-market commercial property managers & regional insurance MGAs/TPAs chasing high-stakes, deadline-driven inbound letters, notices, claims, and forms without enterprise IT budgets.
