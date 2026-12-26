import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Client } from "pg";

const pgDir = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-pg17-"));
const pgData = path.join(pgDir, "data");
const pgLog = path.join(pgDir, "postgres.log");
const pgPort = 55432;
const pgUser = os.userInfo().username;
const adminUrl = `postgres://${pgUser}@127.0.0.1:${pgPort}/carrow_test`;
const appUrl = `postgres://carrow_app:carrow_test_pw@127.0.0.1:${pgPort}/carrow_test`;

process.env.CARROW_PG_POOL_MAX = "2"; // Force aggressive connection reuse across tenants

const {
  withTenantTransaction,
  withUnscopedTransaction,
  checkPostgresHealth,
  closeAllPgPools,
} = await import("../src/lib/pg-adapter.ts");

const orgA = "org_alpha_rls";
const orgB = "org_beta_rls";
const caseA = "cas_alpha_1";
const caseB = "cas_beta_1";

before(async () => {
  // 1. Initialize & start a real ephemeral PostgreSQL 17 cluster
  execFileSync("initdb", ["-D", pgData, "-U", pgUser, "--auth=trust", "--no-locale", "-E", "UTF8"], {
    stdio: "pipe",
  });
  execFileSync(
    "pg_ctl",
    [
      "-D",
      pgData,
      "-l",
      pgLog,
      "-o",
      `-p ${pgPort} -k ${pgDir} -h 127.0.0.1`,
      "start",
    ],
    { stdio: "pipe" }
  );

  // 2. Create database & run migrations 001 + 002
  const boot = new Client({
    connectionString: `postgres://${pgUser}@127.0.0.1:${pgPort}/postgres`,
  });
  await boot.connect();
  await boot.query("CREATE DATABASE carrow_test");
  await boot.end();

  execFileSync("node", ["scripts/migrate_postgres.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: adminUrl },
    stdio: "pipe",
  });

  // 3. Set login + password on non-superuser carrow_app role
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query("ALTER ROLE carrow_app WITH LOGIN PASSWORD 'carrow_test_pw'");
  await admin.end();
});

after(async () => {
  await closeAllPgPools();
  try {
    execFileSync("pg_ctl", ["-D", pgData, "-m", "immediate", "stop"], { stdio: "pipe" });
  } catch {
    // ignore if already stopped
  }
  fs.rmSync(pgDir, { recursive: true, force: true });
});

test("PostgreSQL health check confirms non-superuser carrow_app with NOBYPASSRLS", async () => {
  const health = await checkPostgresHealth(appUrl);
  assert.equal(health.ok, true);
  assert.equal(health.role, "carrow_app");
  assert.equal(health.isSuperuser, false);
  assert.equal(health.canBypassRls, false);
});

test("RLS isolates SELECT, INSERT, UPDATE, and DELETE across tenants on carrow_app", async () => {
  // Seed Tenant A inside Tenant A context
  await withTenantTransaction(
    orgA,
    async (c) => {
      await c.query(
        "INSERT INTO organisations (id, name, slug) VALUES ($1, $2, $3)",
        [orgA, "Alpha Commercial Realty", "alpha-realty"]
      );
      await c.query(
        "INSERT INTO cases (id, org_id, case_number, title) VALUES ($1, $2, $3, $4)",
        [caseA, orgA, "CRW-2026-0001", "Alpha Expired COI Notice"]
      );
      await c.query(
        "INSERT INTO audit_events (id, org_id, actor_label, action, entity_type, entity_id, prev_hash, entry_hash) VALUES ($1, $2, 'alpha@test', 'case.created', 'case', $3, 'GENESIS', 'hash_a1')",
        ["aud_a1", orgA, caseA]
      );
    },
    appUrl
  );

  // Seed Tenant B inside Tenant B context
  await withTenantTransaction(
    orgB,
    async (c) => {
      await c.query(
        "INSERT INTO organisations (id, name, slug) VALUES ($1, $2, $3)",
        [orgB, "Beta Properties LLC", "beta-props"]
      );
      await c.query(
        "INSERT INTO cases (id, org_id, case_number, title) VALUES ($1, $2, $3, $4)",
        [caseB, orgB, "CRW-2026-0001", "Beta Municipal Violation"]
      );
    },
    appUrl
  );

  // 1. Cross-tenant SELECT: Tenant A sees strictly 1 case (its own)
  const aCases = await withTenantTransaction(
    orgA,
    async (c) => (await c.query("SELECT id, org_id, title FROM cases")).rows,
    appUrl
  );
  assert.equal(aCases.length, 1);
  assert.equal(aCases[0].id, caseA);

  // 2. Cross-tenant INSERT: Tenant A cannot insert a row owned by Tenant B (RLS WITH CHECK)
  await assert.rejects(
    () =>
      withTenantTransaction(
        orgA,
        async (c) => {
          await c.query(
            "INSERT INTO cases (id, org_id, case_number, title) VALUES ('cas_forged', $1, 'CRW-2026-9999', 'Forged')",
            [orgB]
          );
        },
        appUrl
      ),
    /row-level security policy/i
  );

  // 3. Cross-tenant UPDATE: Tenant A cannot modify Tenant B's case
  const updCount = await withTenantTransaction(
    orgA,
    async (c) => {
      const r = await c.query("UPDATE cases SET title = 'Tampered' WHERE id = $1", [caseB]);
      return r.rowCount;
    },
    appUrl
  );
  assert.equal(updCount, 0);

  // 4. Cross-tenant DELETE: Tenant A cannot delete Tenant B's case
  const delCount = await withTenantTransaction(
    orgA,
    async (c) => {
      const r = await c.query("DELETE FROM cases WHERE id = $1", [caseB]);
      return r.rowCount;
    },
    appUrl
  );
  assert.equal(delCount, 0);

  // Verify Tenant B's case is completely intact
  const bCases = await withTenantTransaction(
    orgB,
    async (c) => (await c.query("SELECT id, title FROM cases")).rows,
    appUrl
  );
  assert.equal(bCases.length, 1);
  assert.equal(bCases[0].title, "Beta Municipal Violation");
});

test("missing tenant context fails closed (0 rows on SELECT, rejects INSERT)", async () => {
  const rows = await withUnscopedTransaction(
    async (c) => (await c.query("SELECT id FROM cases")).rows,
    appUrl
  );
  assert.equal(rows.length, 0);

  await assert.rejects(
    () =>
      withUnscopedTransaction(
        async (c) => {
          await c.query(
            "INSERT INTO cases (id, org_id, case_number, title) VALUES ('cas_unscoped', $1, 'CRW-2026-8888', 'Unscoped')",
            [orgA]
          );
        },
        appUrl
      ),
    /row-level security policy/i
  );
});

test("transaction rollback leaves zero partial state", async () => {
  await assert.rejects(
    () =>
      withTenantTransaction(
        orgA,
        async (c) => {
          await c.query(
            "INSERT INTO cases (id, org_id, case_number, title) VALUES ('cas_rollback_1', $1, 'CRW-2026-7777', 'Should Rollback')",
            [orgA]
          );
          throw new Error("Simulated mid-tx crash");
        },
        appUrl
      ),
    /Simulated mid-tx crash/
  );

  const check = await withTenantTransaction(
    orgA,
    async (c) => (await c.query("SELECT id FROM cases WHERE id = 'cas_rollback_1'")).rows,
    appUrl
  );
  assert.equal(check.length, 0);
});

test("concurrent tenant requests across tiny connection pool (max=2) never leak context", async () => {
  const tasks = [];
  for (let i = 0; i < 20; i++) {
    const targetOrg = i % 2 === 0 ? orgA : orgB;
    const expectedCaseId = i % 2 === 0 ? caseA : caseB;
    tasks.push(
      withTenantTransaction(
        targetOrg,
        async (c) => {
          const setting = await c.query("SELECT current_setting('app.current_org_id', true) as org");
          const cases = await c.query("SELECT id, org_id FROM cases");
          assert.equal(setting.rows[0].org, targetOrg);
          assert.equal(cases.rows.length, 1);
          assert.equal(cases.rows[0].id, expectedCaseId);
          assert.equal(cases.rows[0].org_id, targetOrg);
        },
        appUrl
      )
    );
  }
  await Promise.all(tasks);
});

test("append-only audit_events rejects UPDATE and DELETE from carrow_app", async () => {
  await assert.rejects(
    () =>
      withTenantTransaction(
        orgA,
        async (c) => {
          await c.query("UPDATE audit_events SET action = 'tampered' WHERE id = 'aud_a1'");
        },
        appUrl
      ),
    /permission denied|append-only/i
  );

  await assert.rejects(
    () =>
      withTenantTransaction(
        orgA,
        async (c) => {
          await c.query("DELETE FROM audit_events WHERE id = 'aud_a1'");
        },
        appUrl
      ),
    /permission denied|append-only/i
  );
});
