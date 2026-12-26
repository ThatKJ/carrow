# API Specification — Carrow REST API

All authenticated routes return JSON, require either a valid `carrow_session` HTTP-only cookie or scoped `Authorization: Bearer crw_...` API key (for `/api/ingest`), and enforce RBAC + `org_id` isolation.

## Auth & Organisation
| Method & Path | Role | Purpose |
|---|---|---|
| `POST /api/auth/signup` | Public | Create org + owner user + default routing rules + signed session cookie |
| `POST /api/auth/login` | Public | Verify `scrypt` password + issue signed session cookie |
| `POST /api/auth/logout` | Any | Clear session cookie |
| `GET /api/auth/me` | Any | Return active user + org profile |
| `GET /api/settings` | Any (`viewer+`) | Fetch org settings, routing rules, team, invites, API keys, integration readiness |
| `PATCH /api/settings` | `admin/owner` | Update confidence threshold, retention days, local-only extraction flag, routing rules |
| `POST /api/settings/invites` | `admin/owner` | Create team invite |
| `POST /api/settings/api-keys` | `admin/owner` | Generate scoped ingest API key (plaintext shown once; SHA-256 stored) |
| `DELETE /api/settings/api-keys` | `admin/owner` | Revoke API key |

## Documents & Intake
| Method & Path | Role | Purpose |
|---|---|---|
| `GET /api/documents` | `viewer+` | List/filter documents (`status`, `intent`, `language`, `security`, `q`) |
| `POST /api/documents` | `operator+` | Multipart batch upload (PDF/PNG/JPG/WEBP/TXT/EML); validates, dedupes, extracts, creates/links case |
| `POST /api/ingest` | API Key (`ingest`) | Programmatic single/multipart ingestion endpoint (returns doc + case IDs) |
| `GET /api/documents/[id]` | `viewer+` | Fetch document metadata, pages, extracted fields (w/ bbox), linked case |
| `GET /api/documents/[id]/file` | `viewer+` | Stream original uploaded file safely (`Content-Disposition: inline`, `X-Content-Type-Options: nosniff`) |
| `GET /api/documents/[id]/pages/[page]` | `viewer+` | Stream rasterized PNG page image |
| `PATCH /api/documents/[id]` | `operator+` | Edit/correct extracted fields (logs `human_corrected` + audit entry), verify, or link to case |
| `POST /api/documents/[id]/reprocess` | `operator+` | Re-run extraction pipeline (`tesseract_basic` or `carrow_hybrid`) |

## Cases, Approvals & External TaskLinks
| Method & Path | Role | Purpose |
|---|---|---|
| `GET /api/cases` | `viewer+` | List/filter cases (`status`, `department`, `priority`, `overdue`, `q`) |
| `POST /api/cases` | `operator+` | Create manual case |
| `GET /api/cases/[id]` | `viewer+` | Full case detail, linked docs, timeline events, approvals, TaskLinks |
| `PATCH /api/cases/[id]` | `operator+` | Update status, department, owner, deadline, priority, draft response, close w/ summary |
| `POST /api/cases/[id]/events` | `operator+` | Add internal note / timeline update |
| `POST /api/cases/[id]/approvals` | `operator+` | Submit outbound response or action to Approval Centre |
| `GET /api/approvals` | `viewer+` | List pending/decided approvals |
| `POST /api/approvals/[id]/decide` | `reviewer/admin/owner` | Approve or reject (mandatory reason on reject; owner/admin required for security quarantine!) |
| `POST /api/cases/[id]/task-links` | `operator+` | Create expiring zero-login external TaskLink (plaintext URL returned once) |
| `DELETE /api/task-links/[id]` | `operator+` | Revoke active TaskLink |
| `GET /api/public/task-links/[token]` | Public (token) | Read scoped TaskLink request (zero internal data exposed) |
| `POST /api/public/task-links/[token]` | Public (token) | Submit external file(s) + note → attaches to parent case + triggers extraction |

## Audit, Analytics & Exports
| Method & Path | Role | Purpose |
|---|---|---|
| `GET /api/analytics` | `viewer+` | Live DB-computed metrics (volume, review rate, overdue, completion time, error rate, automation rate) |
| `GET /api/audit` | `viewer+` | Paginated hash-chained audit events + `verify=true` integrity check |
| `GET /api/audit/export?format=csv|json` | `admin/owner/reviewer` | Downloadable audit trail export |
| `GET /api/cases/[id]/export` | `viewer+` | Downloadable JSON case completion dossier |
| `GET /api/health` | Public | Healthcheck (DB + local `tesseract`/`pdftoppm` availability) |
