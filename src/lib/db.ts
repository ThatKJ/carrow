import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export function getDataDir(): string {
  const configured = process.env.CARROW_DATA_DIR || ".data";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

export function getDbPath(): string {
  return path.join(getDataDir(), "carrow.db");
}

const g = globalThis as unknown as { __carrowDb?: DatabaseSync };

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS organisations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      domain TEXT,
      default_retention_days INTEGER NOT NULL DEFAULT 365,
      confidence_threshold REAL NOT NULL DEFAULT 0.72,
      local_only_extraction INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('owner','admin','reviewer','operator','viewer')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_invites (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      invited_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT UNIQUE NOT NULL,
      scopes TEXT NOT NULL DEFAULT 'ingest',
      last_used_at TEXT,
      expires_at TEXT,
      revoked_at TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      case_number TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      priority TEXT NOT NULL DEFAULT 'normal',
      department TEXT NOT NULL DEFAULT 'Operations',
      owner_user_id TEXT,
      sender_name TEXT,
      sender_email TEXT,
      reference_number TEXT,
      deadline_at TEXT,
      missing_items_json TEXT NOT NULL DEFAULT '[]',
      suggested_steps_json TEXT NOT NULL DEFAULT '[]',
      contradictions_json TEXT NOT NULL DEFAULT '[]',
      draft_response TEXT,
      completion_summary TEXT,
      possible_duplicate_of_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      closed_at TEXT,
      UNIQUE(org_id, case_number)
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      sha256_hash TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'upload',
      page_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'queued',
      duplicate_of_id TEXT,
      document_type TEXT,
      intent TEXT,
      language TEXT,
      urgency TEXT NOT NULL DEFAULT 'normal',
      overall_confidence REAL NOT NULL DEFAULT 0,
      ocr_text TEXT,
      pipeline_version TEXT,
      processing_ms INTEGER DEFAULT 0,
      estimated_cost_usd REAL DEFAULT 0,
      security_flags_json TEXT NOT NULL DEFAULT '[]',
      quality_warnings_json TEXT NOT NULL DEFAULT '[]',
      error_message TEXT,
      uploaded_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_pages (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL,
      image_storage_key TEXT,
      width_px INTEGER NOT NULL DEFAULT 1200,
      height_px INTEGER NOT NULL DEFAULT 1600,
      ocr_text TEXT,
      avg_confidence REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS extracted_fields (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      field_label TEXT NOT NULL,
      field_value TEXT,
      normalized_value TEXT,
      confidence REAL NOT NULL DEFAULT 0,
      page_number INTEGER NOT NULL DEFAULT 1,
      bbox_json TEXT,
      source_span TEXT,
      extraction_method TEXT NOT NULL,
      human_corrected INTEGER NOT NULL DEFAULT 0,
      original_value TEXT,
      corrected_by TEXT,
      corrected_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_events (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT,
      actor_user_id TEXT,
      actor_label TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE CASCADE,
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      approval_type TEXT NOT NULL,
      title TEXT NOT NULL,
      proposed_payload TEXT,
      rationale TEXT,
      evidence_summary TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      requested_by TEXT NOT NULL,
      decided_by TEXT,
      decision_note TEXT,
      created_at TEXT NOT NULL,
      decided_at TEXT
    );

    CREATE TABLE IF NOT EXISTS task_links (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      token_preview TEXT NOT NULL,
      title TEXT NOT NULL,
      instructions TEXT,
      recipient_name TEXT,
      recipient_email TEXT,
      requested_items_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active',
      submission_note TEXT,
      submitted_document_id TEXT,
      view_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      submitted_at TEXT,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS routing_rules (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      intent TEXT NOT NULL,
      department TEXT NOT NULL,
      default_sla_hours INTEGER NOT NULL DEFAULT 48,
      requires_approval INTEGER NOT NULL DEFAULT 1,
      priority TEXT NOT NULL DEFAULT 'normal',
      created_at TEXT NOT NULL,
      UNIQUE(org_id, intent)
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      job_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      next_retry_at TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT UNIQUE NOT NULL,
      org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      actor_user_id TEXT,
      actor_label TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_docs_org_created ON documents(org_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_docs_org_sha ON documents(org_id, sha256_hash);
    CREATE INDEX IF NOT EXISTS idx_cases_org_status ON cases(org_id, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_fields_doc ON extracted_fields(document_id);
    CREATE INDEX IF NOT EXISTS idx_audit_org_seq ON audit_events(org_id, seq ASC);
    CREATE INDEX IF NOT EXISTS idx_approvals_org_case ON approvals(org_id, case_id, status);
    CREATE INDEX IF NOT EXISTS idx_tasklinks_org_case ON task_links(org_id, case_id, status);
    CREATE INDEX IF NOT EXISTS idx_jobs_org_status ON jobs(org_id, status, updated_at DESC);
  `);

  // Idempotent additive migrations for existing SQLite databases
  const addColumnIfMissing = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
    }
  };
  addColumnIfMissing("api_keys", "expires_at", "TEXT");
  addColumnIfMissing("cases", "contradictions_json", "TEXT NOT NULL DEFAULT '[]'");
  addColumnIfMissing("jobs", "next_retry_at", "TEXT");
}

let txDepth = 0;

export function withTransaction<T>(fn: () => T): T {
  const db = getDb();
  if (txDepth > 0) {
    // Nested call inside an already-open transaction uses a savepoint
    const sp = `sp_${txDepth}`;
    txDepth += 1;
    db.exec(`SAVEPOINT ${sp}`);
    try {
      const result = fn();
      db.exec(`RELEASE SAVEPOINT ${sp}`);
      return result;
    } catch (err) {
      db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
      db.exec(`RELEASE SAVEPOINT ${sp}`);
      throw err;
    } finally {
      txDepth -= 1;
    }
  }

  txDepth += 1;
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore if already rolled back
    }
    throw err;
  } finally {
    txDepth -= 1;
  }
}

export function getDb(): DatabaseSync {
  if (!g.__carrowDb) {
    fs.mkdirSync(getDataDir(), { recursive: true });
    const db = new DatabaseSync(getDbPath());
    initSchema(db);
    g.__carrowDb = db;
  }
  return g.__carrowDb;
}

export function nextCaseNumber(orgId: string): string {
  const db = getDb();
  const year = new Date().getUTCFullYear();
  const row = db
    .prepare("SELECT COUNT(*) as c FROM cases WHERE org_id = ?")
    .get(orgId) as { c: number };
  const n = (row?.c ?? 0) + 1;
  return `CRW-${year}-${String(n).padStart(4, "0")}`;
}

export function ensureDefaultRoutingRules(orgId: string) {
  const db = getDb();
  const now = new Date().toISOString();
  const defaults = [
    ["payment_request", "Finance", 72, 1, "normal"],
    ["insurance_claim", "Claims", 48, 1, "high"],
    ["customer_complaint", "Operations", 24, 1, "high"],
    ["legal_notice", "Legal", 24, 1, "critical"],
    ["contract_amendment", "Legal", 72, 1, "high"],
    ["account_correction", "Operations", 48, 1, "normal"],
    ["proof_of_delivery", "Logistics", 48, 0, "normal"],
    ["application", "People Ops", 96, 1, "normal"],
    ["government_notice", "Compliance", 24, 1, "critical"],
    ["general_correspondence", "Operations", 72, 1, "normal"],
  ] as const;

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO routing_rules (id, org_id, intent, department, default_sla_hours, requires_approval, priority, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const [intent, dept, sla, reqApp, prio] of defaults) {
    stmt.run(
      `rr_${orgId}_${intent}`,
      orgId,
      intent,
      dept,
      sla,
      reqApp,
      prio,
      now
    );
  }
}
