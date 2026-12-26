import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

const g = globalThis as unknown as {
  __carrowPgPools?: Map<string, Pool>;
};

function getPoolRegistry(): Map<string, Pool> {
  if (!g.__carrowPgPools) {
    g.__carrowPgPools = new Map();
  }
  return g.__carrowPgPools;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.startsWith("postgres"));
}

export function getPgPool(connectionString?: string): Pool {
  const url = connectionString || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured for PostgreSQL runtime.");
  }
  const registry = getPoolRegistry();
  let pool = registry.get(url);
  if (!pool) {
    pool = new Pool({
      connectionString: url,
      max: Number(process.env.CARROW_PG_POOL_MAX || 20),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl:
        process.env.CARROW_PG_SSL === "true"
          ? { rejectUnauthorized: process.env.CARROW_PG_SSL_REJECT_UNAUTH !== "false" }
          : undefined,
    });
    registry.set(url, pool);
  }
  return pool;
}

export async function closeAllPgPools(): Promise<void> {
  const registry = getPoolRegistry();
  for (const pool of registry.values()) {
    await pool.end();
  }
  registry.clear();
}

export interface TenantQueryClient {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResult<T>>;
}

/**
 * Executes `fn` inside a PostgreSQL transaction with transaction-scoped tenant context:
 *   SELECT set_config('app.current_org_id', $1, true)
 *
 * Because `is_local = true` (equivalent to SET LOCAL), PostgreSQL automatically
 * resets `app.current_org_id` when the transaction COMMITs or ROLLBACKs,
 * preventing tenant context leakage across pooled connections.
 */
export async function withTenantTransaction<T>(
  orgId: string,
  fn: (client: TenantQueryClient) => Promise<T>,
  connectionString?: string
): Promise<T> {
  if (!orgId || typeof orgId !== "string" || !orgId.trim()) {
    throw new Error("Tenant orgId is required for withTenantTransaction.");
  }
  const pool = getPgPool(connectionString);
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_org_id', $1, true)", [orgId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback error on broken connection
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes `fn` inside a transaction with an explicitly EMPTY tenant context.
 * Under FORCE ROW LEVEL SECURITY, any query against a tenant-owned table
 * without an org context will return 0 rows and reject writes (fail-closed).
 */
export async function withUnscopedTransaction<T>(
  fn: (client: TenantQueryClient) => Promise<T>,
  connectionString?: string
): Promise<T> {
  const pool = getPgPool(connectionString);
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_org_id', '', true)");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function checkPostgresHealth(connectionString?: string): Promise<{
  ok: boolean;
  role?: string;
  isSuperuser?: boolean;
  canBypassRls?: boolean;
  error?: string;
}> {
  try {
    const pool = getPgPool(connectionString);
    const res = await pool.query<{
      role: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    }>(
      "SELECT current_user as role, r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user"
    );
    const row = res.rows[0];
    return {
      ok: true,
      role: row?.role,
      isSuperuser: row?.rolsuper,
      canBypassRls: row?.rolbypassrls,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "PostgreSQL health check failed",
    };
  }
}
