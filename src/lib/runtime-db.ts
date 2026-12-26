import type { SQLInputValue } from "node:sqlite";
import { getDb } from "./db";
import {
  isPostgresConfigured,
  withTenantTransaction,
  withUnscopedTransaction,
  type TenantQueryClient,
} from "./pg-adapter";

export interface RuntimeDbClient {
  readonly dialect: "postgres" | "sqlite";
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

/**
 * Prevents silent fallback to SQLite in production.
 * In NODE_ENV=production, DATABASE_URL (PostgreSQL) is mandatory unless
 * CARROW_ALLOW_SQLITE_IN_PROD=1 is explicitly set for local smoke tests.
 */
export function assertProductionDatabaseReady(): void {
  if (
    process.env.NODE_ENV === "production" &&
    !isPostgresConfigured() &&
    process.env.CARROW_ALLOW_SQLITE_IN_PROD !== "1"
  ) {
    throw new Error(
      "[carrow-db] Production mode requires PostgreSQL DATABASE_URL; refusing silent SQLite fallback."
    );
  }
}

export function activeDatabaseDialect(): "postgres" | "sqlite" {
  assertProductionDatabaseReady();
  return isPostgresConfigured() ? "postgres" : "sqlite";
}

/**
 * Converts `?` positional placeholders into PostgreSQL `$1, $2, ...`
 * while skipping single-quoted SQL string literals.
 */
export function toPostgresSql(sql: string): string {
  let out = "";
  let idx = 0;
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (!inSingle && ch === "?") {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizePgRow<T>(row: Record<string, unknown> | undefined): T | undefined {
  if (!row) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Date) {
      out[k] = v.toISOString();
    } else if (
      v !== null &&
      typeof v === "object" &&
      (k.endsWith("_json") || k === "bbox_json")
    ) {
      // Preserve JSON-string contract expected by UI and existing services
      out[k] = JSON.stringify(v);
    } else if (typeof v === "boolean") {
      // Normalize boolean columns (human_corrected, requires_approval, local_only_extraction)
      // to 1/0 for backward compatibility with existing UI checks
      out[k] = v ? 1 : 0;
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function wrapPgClient(pg: TenantQueryClient): RuntimeDbClient {
  return {
    dialect: "postgres",
    async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await pg.query(toPostgresSql(sql), params);
      return normalizePgRow<T>(res.rows[0] as Record<string, unknown> | undefined);
    },
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await pg.query(toPostgresSql(sql), params);
      return res.rows.map((r) => normalizePgRow<T>(r as Record<string, unknown>) as T);
    },
    async run(sql: string, params: unknown[] = []) {
      const res = await pg.query(toPostgresSql(sql), params);
      return { changes: res.rowCount ?? 0 };
    },
  };
}

function wrapSqliteClient(): RuntimeDbClient {
  const db = getDb();
  return {
    dialect: "sqlite",
    async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return db.prepare(sql).get(...(params as SQLInputValue[])) as T | undefined;
    },
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return db.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    async run(sql: string, params: unknown[] = []) {
      const res = db.prepare(sql).run(...(params as SQLInputValue[]));
      return { changes: Number(res.changes ?? 0) };
    },
  };
}

let sqliteAsyncTxDepth = 0;

async function runSqliteAsyncTx<T>(fn: (db: RuntimeDbClient) => Promise<T>): Promise<T> {
  const raw = getDb();
  const client = wrapSqliteClient();
  if (sqliteAsyncTxDepth > 0) {
    const sp = `asp_${sqliteAsyncTxDepth}`;
    sqliteAsyncTxDepth += 1;
    raw.exec(`SAVEPOINT ${sp}`);
    try {
      const res = await fn(client);
      raw.exec(`RELEASE SAVEPOINT ${sp}`);
      return res;
    } catch (err) {
      raw.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
      raw.exec(`RELEASE SAVEPOINT ${sp}`);
      throw err;
    } finally {
      sqliteAsyncTxDepth -= 1;
    }
  }
  sqliteAsyncTxDepth += 1;
  raw.exec("BEGIN IMMEDIATE");
  try {
    const res = await fn(client);
    raw.exec("COMMIT");
    return res;
  } catch (err) {
    try {
      raw.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  } finally {
    sqliteAsyncTxDepth -= 1;
  }
}

/**
 * Executes a tenant-scoped database transaction.
 * - On PostgreSQL: sets transaction-local `app.current_org_id` via `SET LOCAL`
 *   so FORCE ROW LEVEL SECURITY isolates every query and prevents pool leaks.
 * - On SQLite (dev/test only): runs inside BEGIN IMMEDIATE / SAVEPOINT.
 */
export async function withOrgDb<T>(
  orgId: string,
  fn: (db: RuntimeDbClient) => Promise<T>
): Promise<T> {
  assertProductionDatabaseReady();
  if (isPostgresConfigured()) {
    return withTenantTransaction(orgId, (pg) => fn(wrapPgClient(pg)));
  }
  return runSqliteAsyncTx(fn);
}

/**
 * Executes an unscoped transaction (empty `app.current_org_id` on Postgres)
 * strictly for pre-auth SECURITY DEFINER lookup functions (login, API key hash,
 * public TaskLink hash). Direct tenant-table reads fail closed with 0 rows.
 */
export async function withSystemDb<T>(
  fn: (db: RuntimeDbClient) => Promise<T>
): Promise<T> {
  assertProductionDatabaseReady();
  if (isPostgresConfigured()) {
    return withUnscopedTransaction((pg) => fn(wrapPgClient(pg)));
  }
  return runSqliteAsyncTx(fn);
}

/**
 * Dialect-safe helper for default routing rules inside an active transaction.
 */
export async function ensureDefaultRoutingRulesAsync(
  db: RuntimeDbClient,
  orgId: string
): Promise<void> {
  const now = new Date().toISOString();
  const defaults = [
    ["payment_request", "Finance", 72, true, "normal"],
    ["insurance_claim", "Claims", 48, true, "high"],
    ["customer_complaint", "Operations", 24, true, "high"],
    ["legal_notice", "Legal", 24, true, "critical"],
    ["contract_amendment", "Legal", 72, true, "high"],
    ["account_correction", "Operations", 48, true, "normal"],
    ["proof_of_delivery", "Logistics", 48, false, "normal"],
    ["application", "People Ops", 96, true, "normal"],
    ["government_notice", "Compliance", 24, true, "critical"],
    ["general_correspondence", "Operations", 72, true, "normal"],
  ] as const;

  const sql =
    db.dialect === "postgres"
      ? `INSERT INTO routing_rules (id, org_id, intent, department, default_sla_hours, requires_approval, priority, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (org_id, intent) DO NOTHING`
      : `INSERT OR IGNORE INTO routing_rules (id, org_id, intent, department, default_sla_hours, requires_approval, priority, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

  for (const [intent, dept, sla, reqApp, prio] of defaults) {
    await db.run(sql, [
      `rr_${orgId}_${intent}`,
      orgId,
      intent,
      dept,
      sla,
      db.dialect === "postgres" ? reqApp : reqApp ? 1 : 0,
      prio,
      now,
    ]);
  }
}

export async function nextCaseNumberAsync(
  db: RuntimeDbClient,
  orgId: string
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const row = await db.get<{ c: string | number }>(
    "SELECT COUNT(*) as c FROM cases WHERE org_id = ?",
    [orgId]
  );
  const n = Number(row?.c ?? 0) + 1;
  return `CRW-${year}-${String(n).padStart(4, "0")}`;
}
