# Database Schema — Carrow

Both the local SQLite schema (auto-initialized & migrated in `src/lib/db.ts`) and the production **PostgreSQL + RLS** migration (`migrations/001_postgres_rls.sql`) share identical domain entities.

## Core Tables

1. **`organisations`** — `id`, `name`, `slug`, `domain`, `default_retention_days`, `confidence_threshold`, `local_only_extraction`, `created_at`
2. **`users`** — `id`, `org_id`, `email` (UNIQUE), `name`, `password_hash` (`scrypt` salt:hash), `role` (`owner|admin|reviewer|operator|viewer`), `created_at`
3. **`team_invites`** — `id`, `org_id`, `email`, `role`, `token_hash`, `invited_by`, `status` (`pending|accepted|revoked`), `expires_at`, `created_at`
4. **`api_keys`** — `id`, `org_id`, `name`, `key_prefix`, `key_hash` (SHA-256), `scopes`, `last_used_at`, `revoked_at`, `created_by`, `created_at`
5. **`documents`** — `id`, `org_id`, `case_id` (nullable FK), `filename`, `mime_type`, `byte_size`, `sha256_hash`, `storage_key`, `channel` (`upload|batch|api|email|tasklink`), `page_count`, `status` (`queued|processing|extracted|needs_review|verified|quarantined|failed`), `duplicate_of_id`, `document_type`, `intent`, `language`, `urgency` (`low|normal|high|critical`), `overall_confidence`, `ocr_text`, `pipeline_version`, `processing_ms`, `estimated_cost_usd`, `security_flags_json`, `error_message`, `uploaded_by`, `created_at`, `updated_at`
6. **`document_pages`** — `id`, `org_id`, `document_id`, `page_number`, `image_storage_key`, `width_px`, `height_px`, `ocr_text`, `avg_confidence`
7. **`extracted_fields`** — `id`, `org_id`, `document_id`, `field_key`, `field_label`, `field_value`, `normalized_value`, `confidence`, `page_number`, `bbox_json` (`{x,y,w,h}`), `source_span`, `extraction_method`, `human_corrected` (0/1), `original_value`, `corrected_by`, `corrected_at`, `created_at`
8. **`cases`** — `id`, `org_id`, `case_number` (`CRW-2026-0001`), `title`, `summary`, `status` (`open|in_review|awaiting_external|awaiting_approval|resolved|closed`), `priority` (`low|normal|high|critical`), `department`, `owner_user_id`, `sender_name`, `sender_email`, `reference_number`, `deadline_at`, `missing_items_json`, `suggested_steps_json`, `draft_response`, `completion_summary`, `possible_duplicate_of_id`, `created_at`, `updated_at`, `closed_at`
9. **`case_events`** — `id`, `org_id`, `case_id`, `event_type`, `title`, `detail`, `actor_user_id`, `actor_label`, `metadata_json`, `created_at`
10. **`approvals`** — `id`, `org_id`, `case_id`, `document_id`, `approval_type` (`outbound_response|high_risk_action|security_quarantine|case_closure`), `title`, `proposed_payload`, `rationale`, `evidence_summary`, `status` (`pending|approved|rejected`), `requested_by`, `decided_by`, `decision_note`, `created_at`, `decided_at`
11. **`task_links`** — `id`, `org_id`, `case_id`, `token_hash` (UNIQUE SHA-256), `token_preview`, `title`, `instructions`, `recipient_name`, `recipient_email`, `requested_items_json`, `status` (`active|submitted|expired|revoked`), `submission_note`, `submitted_document_id`, `view_count`, `expires_at`, `created_by`, `created_at`, `submitted_at`, `revoked_at`
12. **`routing_rules`** — `id`, `org_id`, `intent`, `department`, `default_sla_hours`, `requires_approval`, `priority`, `created_at`
13. **`jobs`** — `id`, `org_id`, `job_type`, `entity_id`, `idempotency_key` (UNIQUE), `status` (`queued|running|completed|failed|dead_letter`), `attempts`, `max_attempts`, `last_error`, `created_at`, `updated_at`
14. **`audit_events`** (append-only hash chain!) — `id`, `seq` (AUTOINCREMENT), `org_id`, `actor_user_id`, `actor_label`, `action`, `entity_type`, `entity_id`, `payload_json`, `prev_hash`, `entry_hash` (`SHA-256`), `created_at`

## Multi-Tenant Guarantees
- Every query in `src/lib/db.ts` takes `orgId` explicitly.
- Foreign-key lookups validate `entity.org_id === session.orgId` before returning data or streaming files.
- `migrations/001_postgres_rls.sql` defines `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` on every tenant table using `current_setting('app.current_org_id')`.
