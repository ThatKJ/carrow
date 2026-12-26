# Feature Specification — Required Interfaces

Every interface listed in the brief is evaluated and specified below:

| # | Interface | Route | Necessary for v1? | Exact Purpose & Working Controls |
|---:|---|---|---|---|
| 1 | **Public Landing Page** | `/` | Yes | Crisp editorial positioning (Linear/Vercel aesthetic), interactive product preview framed with real workflow steps, security honesty note, CTA to demo/signup |
| 2 | **Command Centre (Dashboard)** | `/app` | Yes | Live KPIs (incoming docs, processing success, review rate, avg completion time, open/overdue cases, extraction error rate, automation rate), urgent queue, recent hash-chained activity |
| 3 | **Document Inbox & Batch Intake** | `/app/inbox` | Yes | Drag-and-drop multi-file upload (PDF/PNG/JPG/WEBP/TXT/EML), progress status, SHA-256 duplicate badge, filter by status/intent/language/security flag, search |
| 4 | **Document Viewer + Verification** | `/app/documents/[id]` | Yes | Real rendered scan/page image(s) w/ interactive SVG bounding-box overlays, page switcher, zoom, OCR text tab, editable extracted fields w/ confidence bars + evidence jump, security flags banner, Verify & Create/Link Case actions |
| 5 | **Case Management List** | `/app/cases` | Yes | Filterable case ledger (status, department, priority, overdue), inline SLA countdown, duplicate warnings, create manual case |
| 6 | **Case Detail + Timeline** | `/app/cases/[id]` | Yes | Full correspondence thread (linked docs + external TaskLink submissions), missing-info checklist, AI-suggested next steps, response draft composer, assign department/owner, due date, close case w/ completion summary |
| 7 | **Department Assignment** | Inside `/app/cases` & `/app/settings` | Yes (embedded) | Assign departments (`Operations`, `Claims`, `Finance`, `Legal`, `Property Ops`, `Compliance`) + specific team members; default routing rules in Settings |
| 8 | **External Request Links (TaskLinks)** | `/app/cases/[id]` + `/t/[token]` | Yes | Create expiring/revocable scoped link from any case; public zero-login mobile-friendly upload & message portal |
| 9 | **Human Approval Centre** | `/app/approvals` | Yes | Queue of pending outbound responses, consequential actions, and security-flagged docs with evidence links, edit-before-approve, Approve / Reject w/ mandatory reason |
| 10 | **Automation Rules Config** | `/app/settings` (Rules tab) | Yes | Confidence threshold slider, intent→department routing table, retention days, local-only extraction toggle |
| 11 | **Audit & Compliance Centre** | `/app/audit` | Yes | Append-only SHA-256 hash-chained Ledger, live **Verify Chain Integrity** check, filter by event/actor/entity, CSV & JSON export |
| 12 | **Analytics** | `/app/analytics` | Yes | Real SQL-computed metrics (volume by intent/language/channel, status funnel, human correction rate, SLA health, extraction latency & cost estimate) |
| 13 | **Integrations & API** | `/app/settings` (API tab) | Yes | Scoped ingest API key generation/revocation, live `curl` example for `POST /api/ingest`, honest status of Email IMAP & Cloud VLM/Azure adapters |
| 14 | **Organisation Admin** | `/app/settings` (Org/Team tab) | Yes | Org profile, team member invites & role management, data export/retention settings |
