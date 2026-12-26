import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { Client } from "pg";

const { assertProductionDatabaseReady } = await import("../src/lib/runtime-db.ts");

const pgDir = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-e2e-pg17-"));
const pgData = path.join(pgDir, "data");
const pgLog = path.join(pgDir, "postgres.log");
const dataDir = path.join(pgDir, "blobs");
fs.mkdirSync(dataDir, { recursive: true });

const pgPort = 55434;
const appPort = 3097;
const baseUrl = `http://127.0.0.1:${appPort}`;
const pgUser = os.userInfo().username;
const adminUrl = `postgres://${pgUser}@127.0.0.1:${pgPort}/carrow_e2e`;
const appUrl = `postgres://carrow_app:carrow_e2e_pw@127.0.0.1:${pgPort}/carrow_e2e`;

let srv;

before(async () => {
  // 1. Start real PostgreSQL 17 cluster & apply ALL migrations (001, 002, 003)
  execFileSync("initdb", ["-D", pgData, "-U", pgUser, "--auth=trust", "--no-locale", "-E", "UTF8"], {
    stdio: "pipe",
  });
  execFileSync(
    "pg_ctl",
    ["-D", pgData, "-l", pgLog, "-o", `-p ${pgPort} -k ${pgDir} -h 127.0.0.1`, "start"],
    { stdio: "pipe" }
  );

  const boot = new Client({
    connectionString: `postgres://${pgUser}@127.0.0.1:${pgPort}/postgres`,
  });
  await boot.connect();
  await boot.query("CREATE DATABASE carrow_e2e");
  await boot.end();

  execFileSync("node", ["scripts/migrate_postgres.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: adminUrl },
    stdio: "pipe",
  });

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query("ALTER ROLE carrow_app WITH LOGIN PASSWORD 'carrow_e2e_pw'");
  await admin.end();

  // 2. Start real built Next.js production server backed strictly by PostgreSQL (carrow_app)
  srv = spawn("npx", ["next", "start", "-p", String(appPort)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: appUrl,
      CARROW_DATA_DIR: dataDir,
      CARROW_PG_POOL_MAX: "3",
      CARROW_SESSION_SECRET: "e8f2a9c4b1d70365f4a8e2c9b6d10743a5c8f1e4b9d20637",
      CARROW_APP_URL: baseUrl,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Next.js production server failed to become healthy");
});

after(async () => {
  if (srv) srv.kill("SIGTERM");
  try {
    execFileSync("pg_ctl", ["-D", pgData, "-m", "immediate", "stop"], { stdio: "pipe" });
  } catch {
    // ignore
  }
  fs.rmSync(pgDir, { recursive: true, force: true });
});

test("production guard refuses silent SQLite fallback when DATABASE_URL is absent", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevDb = process.env.DATABASE_URL;
  const prevAllow = process.env.CARROW_ALLOW_SQLITE_IN_PROD;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.DATABASE_URL;
    delete process.env.CARROW_ALLOW_SQLITE_IN_PROD;
    assert.throws(
      () => assertProductionDatabaseReady(),
      /Production mode requires PostgreSQL DATABASE_URL/
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevAllow === undefined) delete process.env.CARROW_ALLOW_SQLITE_IN_PROD;
    else process.env.CARROW_ALLOW_SQLITE_IN_PROD = prevAllow;
  }
});

test("full application E2E on live PostgreSQL 17 (carrow_app): RLS isolation, concurrency, closure gate, audit & PG outage handling", async () => {
  // 1. Verify /api/health confirms PostgreSQL + non-superuser carrow_app + distributed PG rate limit
  const health = await (await fetch(`${baseUrl}/api/health`)).json();
  assert.equal(health.status, "ok");
  assert.equal(health.backends.database, "postgres");
  assert.equal(health.backends.rateLimit, "postgres");
  assert.equal(health.postgres.role, "carrow_app");
  assert.equal(health.postgres.isSuperuser, false);
  assert.equal(health.postgres.canBypassRls, false);

  // 2. Signup Tenant A & Tenant B via real HTTP API
  const signupA = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      orgName: "Harborline Alpha Realty",
      name: "Alice Owner",
      email: "alice@alpha-pg.local",
      password: "StrongPassword!2026",
    }),
  });
  assert.equal(signupA.status, 201);
  const cookieA = signupA.headers.get("set-cookie").split(";")[0];

  const signupB = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      orgName: "Summit Beta Properties",
      name: "Bob Owner",
      email: "bob@beta-pg.local",
      password: "StrongPassword!2026",
    }),
  });
  assert.equal(signupB.status, 201);
  const cookieB = signupB.headers.get("set-cookie").split(";")[0];

  // 3. Upload synthetic property COI notice for Tenant A & invoice for Tenant B
  const uploadFor = async (cookie, corpusFile) => {
    const buf = fs.readFileSync(path.resolve(process.cwd(), "tests/corpus", corpusFile));
    const form = new FormData();
    form.append("file", new Blob([buf], { type: "image/png" }), corpusFile);
    const res = await fetch(`${baseUrl}/api/documents`, {
      method: "POST",
      headers: { Cookie: cookie },
      body: form,
    });
    assert.equal(res.status, 201);
    const json = await res.json();
    assert.equal(json.results[0].ok, true);
    return json.results[0];
  };

  const docA = await uploadFor(cookieA, "15_property_coi_notice.png");
  const docB = await uploadFor(cookieB, "02_invoice_table.png");

  // Fetch Tenant B's approvals, API key, and TaskLink
  const aprListB = await (
    await fetch(`${baseUrl}/api/approvals`, { headers: { Cookie: cookieB } })
  ).json();
  const aprB = aprListB.approvals[0];
  assert.ok(aprB);

  const keyBRes = await fetch(`${baseUrl}/api/settings/api-keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieB },
    body: JSON.stringify({ name: "Beta Scanner", expiresInDays: 30 }),
  });
  assert.equal(keyBRes.status, 201);
  const keyB = await keyBRes.json();

  const linkBRes = await fetch(`${baseUrl}/api/cases/${docB.caseId}/task-links`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieB },
    body: JSON.stringify({
      title: "Beta COI Request",
      requestedItems: ["ACORD 25"],
      expiresInDays: 7,
    }),
  });
  assert.equal(linkBRes.status, 201);
  const linkB = await linkBRes.json();

  // 4. APPLICATION-LEVEL CROSS-TENANT ISOLATION (Tenant A vs Tenant B)
  assert.equal(
    (await fetch(`${baseUrl}/api/documents/${docB.documentId}`, { headers: { Cookie: cookieA } })).status,
    404
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/documents/${docB.documentId}/file`, { headers: { Cookie: cookieA } })).status,
    404
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/cases/${docB.caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({ priority: "low" }),
      })
    ).status,
    404
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/approvals/${aprB.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({ decision: "approved" }),
      })
    ).status,
    404
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/task-links/${linkB.id}`, {
        method: "DELETE",
        headers: { Cookie: cookieA },
      })
    ).status,
    404
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/settings/api-keys?id=${keyB.id}`, {
        method: "DELETE",
        headers: { Cookie: cookieA },
      })
    ).status,
    404
  );

  // Tenant A audit ledger contains ZERO Org B entities and valid hash chain
  const auditA = await (
    await fetch(`${baseUrl}/api/audit`, { headers: { Cookie: cookieA } })
  ).json();
  assert.equal(auditA.chain.valid, true);
  assert.ok(auditA.events.every((e) => e.entity_id !== docB.documentId && e.entity_id !== docB.caseId));

  // 5. CONCURRENT PUBLIC TASKLINK SUBMISSION (strictly 1 wins, 1 gets 409)
  const linkARes = await fetch(`${baseUrl}/api/cases/${docA.caseId}/task-links`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieA },
    body: JSON.stringify({
      title: "Upload Renewed COI",
      recipientName: "Pacific Vendor",
      requestedItems: ["Updated ACORD 25"],
      expiresInDays: 7,
    }),
  });
  assert.equal(linkARes.status, 201);
  const linkA = await linkARes.json();

  const submitOnce = () => {
    const f = new FormData();
    f.append("note", "Attached renewed $2M GL certificate.");
    return fetch(`${baseUrl}/api/public/task-links/${linkA.token}`, {
      method: "POST",
      body: f,
    });
  };
  const [tl1, tl2] = await Promise.all([submitOnce(), submitOnce()]);
  const tlStatuses = [tl1.status, tl2.status].sort();
  assert.deepEqual(tlStatuses, [200, 409]);

  // 6. SERVER-SIDE CLOSURE GATE & CONCURRENT APPROVAL RACE
  const prematureClose = await fetch(`${baseUrl}/api/cases/${docA.caseId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookieA },
    body: JSON.stringify({ status: "closed" }),
  });
  assert.equal(prematureClose.status, 409);

  const aprListA = await (
    await fetch(`${baseUrl}/api/approvals`, { headers: { Cookie: cookieA } })
  ).json();
  const aprA = aprListA.approvals.find((a) => a.status === "pending");
  assert.ok(aprA);

  const decideOnce = () =>
    fetch(`${baseUrl}/api/approvals/${aprA.id}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({ decision: "approved", note: "Verified COI" }),
    });
  const [ap1, ap2] = await Promise.all([decideOnce(), decideOnce()]);
  assert.deepEqual([ap1.status, ap2.status].sort(), [200, 409]);

  // Now closure succeeds with verified proof!
  const finalClose = await fetch(`${baseUrl}/api/cases/${docA.caseId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookieA },
    body: JSON.stringify({
      status: "closed",
      completionSummary: "Closed end-to-end on live PostgreSQL 17 with RLS.",
    }),
  });
  assert.equal(finalClose.status, 200);

  // Verify final audit chain integrity
  const finalAuditA = await (
    await fetch(`${baseUrl}/api/audit`, { headers: { Cookie: cookieA } })
  ).json();
  assert.equal(finalAuditA.chain.valid, true);
  assert.ok(finalAuditA.chain.checkedCount >= 6);

  // 7. POSTGRESQL OUTAGE HANDLING: stop Postgres and verify graceful degraded health (no crash)
  execFileSync("pg_ctl", ["-D", pgData, "-m", "immediate", "stop"], { stdio: "pipe" });
  const degradedRes = await fetch(`${baseUrl}/api/health`);
  const degraded = await degradedRes.json();
  assert.equal(degraded.status, "degraded");
  assert.equal(degraded.postgres.ok, false);
});
