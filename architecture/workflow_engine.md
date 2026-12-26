# Workflow Engine — Deterministic Case Execution

## 1. Case State Machine
Control flow is **strictly deterministic** — an LLM/extractor never invents states or skips approval gates.

```
[Document Uploaded]
       │
       ▼
  queued ──► processing ──► (error x3) ──► dead_letter
                 │
                 ├── security flag ──► quarantined ──► [Admin/Owner Approval]
                 │
                 ├── conf < threshold ──► needs_review ──► [Human Verify/Edit]
                 │
                 └── conf >= threshold ──► extracted
                                               │
                                               ▼
                                    [Case Linker / Deduper]
                                    ├── Exact SHA-256 dup ──► linked w/ dup badge
                                    ├── Fuzzy ref/sender match ──► possible_duplicate_of_id
                                    └── New case ──► open (dept + SLA + missing checklist)
                                                         │
                                     ┌───────────────────┼───────────────────┐
                                     ▼                   ▼                   ▼
                              awaiting_external   awaiting_approval      in_review
                                 (TaskLink)         (Approval Ctr)
                                     │                   │
                                     └─────────┬─────────┘
                                               ▼
                                            resolved ──► closed (+ completion summary + audit hash)
```

## 2. Job Queue, Idempotency & Retries
- Every intake action inserts a row into `jobs` keyed by a deterministic `idempotency_key` (`extract:${docId}:${pipelineVersion}`).
- Re-uploading or double-clicking submit cannot create duplicate cases or duplicate downstream approvals.
- Failed runs increment `attempts`, capture `last_error`, and transition to `dead_letter` once `attempts >= max_attempts` (3). Operators can trigger `POST /api/documents/[id]/reprocess`.

## 3. Policy Gates (Non-Bypassable)
- **Outbound response drafts** require an `approvals` record approved by `reviewer`, `admin`, or `owner`.
- **Security-quarantined documents** require approval by `admin` or `owner` (operators and reviewers cannot clear quarantine).
- **Routing rules** (per `org_id` + `intent`) assign department, SLA hours, priority, and `requires_approval` automatically — configurable in `/app/settings`.
