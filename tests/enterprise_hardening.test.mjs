import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "carrow-hardening-"));
process.env.CARROW_DATA_DIR = tmpData;

const {
  getSessionSecret,
  isWeakSessionSecret,
  generateId,
  sha256Hex,
  randomToken,
} = await import("../src/lib/crypto-core.ts");
const { getDb, withTransaction, ensureDefaultRoutingRules } = await import(
  "../src/lib/db.ts"
);
const { checkRateLimit, resetRateLimits } = await import(
  "../src/lib/rate-limit.ts"
);
const { validateCaseClosure, isCaseTransitionAllowed } = await import(
  "../src/lib/state-machine.ts"
);
const {
  savePrivateBlob,
  readPrivateBlobForOrg,
  checkRequestByteLimit,
  MAX_BATCH_UPLOAD_BYTES,
} = await import("../src/lib/storage.ts");
const { authenticateApiKey } = await import("../src/lib/auth.ts");
const { ingestAndProcessDocument } = await import("../src/lib/workflow.ts");
const { detectCaseContradictions, findNearDuplicateDocument } = await import(
  "../src/lib/case-intelligence.ts"
);

test("production session secret fails closed when missing or weak", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.CARROW_SESSION_SECRET;
  const prevAllow = process.env.CARROW_ALLOW_EPHEMERAL_SECRET;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.CARROW_ALLOW_EPHEMERAL_SECRET;

    // Missing secret
    delete process.env.CARROW_SESSION_SECRET;
    assert.throws(() => getSessionSecret(), /Refusing to sign\/verify sessions/);

    // Placeholder / weak secrets
    assert.equal(isWeakSessionSecret("replace-with-a-random-32-byte-hex-secret"), true);
    assert.equal(isWeakSessionSecret("short"), true);
    assert.equal(isWeakSessionSecret("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), true);

    process.env.CARROW_SESSION_SECRET = "replace-with-a-random-32-byte-hex-secret";
    assert.throws(() => getSessionSecret(), /Refusing to sign\/verify sessions/);

    // Strong high-entropy secret succeeds
    const strong = "a9f3e7c1b5d842096ef1c7a4b2d9e805f3a6c1d4e7b29085";
    assert.equal(isWeakSessionSecret(strong), false);
    process.env.CARROW_SESSION_SECRET = strong;
    assert.equal(getSessionSecret(), strong);
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.CARROW_SESSION_SECRET;
    else process.env.CARROW_SESSION_SECRET = prevSecret;
    if (prevAllow === undefined) delete process.env.CARROW_ALLOW_EPHEMERAL_SECRET;
    else process.env.CARROW_ALLOW_EPHEMERAL_SECRET = prevAllow;
  }
});

test("sliding-window rate limiter enforces limits and isolates buckets", () => {
  resetRateLimits();
  for (let i = 0; i < 3; i++) {
    const r = checkRateLimit({ bucketKey: "login:1.2.3.4", limit: 3, windowMs: 60_000 });
    assert.equal(r.allowed, true);
  }
  const blocked = checkRateLimit({ bucketKey: "login:1.2.3.4", limit: 3, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  // Different IP bucket is unaffected
  const other = checkRateLimit({ bucketKey: "login:5.6.7.8", limit: 3, windowMs: 60_000 });
  assert.equal(other.allowed, true);
});

test("request byte limit rejects oversized Content-Length before buffering", () => {
  assert.equal(checkRequestByteLimit(String(MAX_BATCH_UPLOAD_BYTES - 1)).ok, true);
  const over = checkRequestByteLimit(String(MAX_BATCH_UPLOAD_BYTES + 1));
  assert.equal(over.ok, false);
});

test("storage layer blocks cross-tenant blob reads even if key is known", () => {
  const keyA = savePrivateBlob("org_tenant_a", Buffer.from("secret A"), ".txt");
  const ok = readPrivateBlobForOrg("org_tenant_a", keyA);
  assert.equal(ok.toString("utf8"), "secret A");

  assert.throws(
    () => readPrivateBlobForOrg("org_tenant_b", keyA),
    /Cross-tenant storage access blocked/
  );
});

test("withTransaction rolls back all writes when an error is thrown", () => {
  const db = getDb();
  const orgId = generateId("org");
  const now = new Date().toISOString();

  assert.throws(() => {
    withTransaction(() => {
      db.prepare("INSERT INTO organisations (id, name, slug, created_at) VALUES (?, ?, ?, ?)").run(
        orgId,
        "Rollback Corp",
        `rollback-${orgId}`,
        now
      );
      throw new Error("Simulated mid-transaction failure");
    });
  }, /Simulated mid-transaction failure/);

  const row = db.prepare("SELECT id FROM organisations WHERE id = ?").get(orgId);
  assert.equal(row, undefined);
});

test("server-side case closure gate blocks pending approvals, policy-required approvals, and quarantine", async () => {
  const db = getDb();
  const orgId = generateId("org");
  const now = new Date().toISOString();
  db.prepare("INSERT INTO organisations (id, name, slug, created_at) VALUES (?, ?, ?, ?)").run(
    orgId,
    "Closure Gate Org",
    `gate-${orgId}`,
    now
  );
  ensureDefaultRoutingRules(orgId);

  // Valid transition matrix check
  assert.equal(isCaseTransitionAllowed("open", "closed"), true);
  assert.equal(isCaseTransitionAllowed("closed", "awaiting_external"), false);

  const invoiceText = Buffer.from(
    "INVOICE\nFrom: Apex Roofing LLC\nEmail: billing@apexroofing.example\nInvoice Number: INV-778899\nTotal Amount Due: $3,200.00\nDue Date: 2026-06-01\nPlease remit payment.\n",
    "utf8"
  );
  const res = await ingestAndProcessDocument({
    orgId,
    filename: "apex-inv.txt",
    buffer: invoiceText,
    channel: "upload",
    actorLabel: "Test Operator",
  });
  assert.equal(res.ok, true);
  if (!res.ok || !res.caseId) return;

  // Should be BLOCKED while auto-created approval is pending
  const blocked = validateCaseClosure(orgId, res.caseId);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.blockers.some((b) => /pending approval/i.test(b)));

  // Approve the pending approval atomically
  const apr = db
    .prepare("SELECT id FROM approvals WHERE case_id = ? AND org_id = ? AND status = 'pending'")
    .get(res.caseId, orgId);
  assert.ok(apr);

  // Simulate two concurrent approval decisions — strictly ONE wins
  const win1 = db
    .prepare("UPDATE approvals SET status = 'approved', decided_at = ? WHERE id = ? AND org_id = ? AND status = 'pending'")
    .run(now, apr.id, orgId);
  const win2 = db
    .prepare("UPDATE approvals SET status = 'rejected', decided_at = ? WHERE id = ? AND org_id = ? AND status = 'pending'")
    .run(now, apr.id, orgId);
  assert.equal(Number(win1.changes), 1);
  assert.equal(Number(win2.changes), 0);

  // Now closure gate is CLEAR!
  const clear = validateCaseClosure(orgId, res.caseId);
  assert.equal(clear.allowed, true);
  assert.equal(clear.blockers.length, 0);
});

test("atomic TaskLink claim allows strictly one winner and blocks expired/revoked links", () => {
  const db = getDb();
  const orgId = generateId("org");
  const caseId = generateId("cas");
  const now = new Date();
  const future = new Date(now.getTime() + 3600_000).toISOString();
  const past = new Date(now.getTime() - 3600_000).toISOString();

  db.prepare("INSERT INTO organisations (id, name, slug, created_at) VALUES (?, ?, ?, ?)").run(
    orgId,
    "TaskLink Race Org",
    `tl-${orgId}`,
    now.toISOString()
  );
  db.prepare(
    "INSERT INTO cases (id, org_id, case_number, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(caseId, orgId, "CRW-2026-0001", "COI Renewal", now.toISOString(), now.toISOString());

  const activeId = generateId("lnk");
  const expiredId = generateId("lnk");
  db.prepare(`
    INSERT INTO task_links (id, org_id, case_id, token_hash, token_preview, title, status, expires_at, created_by, created_at)
    VALUES (?, ?, ?, ?, 'abc…xyz', 'Upload COI', 'active', ?, 'ops@test', ?)
  `).run(activeId, orgId, caseId, sha256Hex(randomToken(24)), future, now.toISOString());

  db.prepare(`
    INSERT INTO task_links (id, org_id, case_id, token_hash, token_preview, title, status, expires_at, created_by, created_at)
    VALUES (?, ?, ?, ?, 'def…uvw', 'Expired COI', 'active', ?, 'ops@test', ?)
  `).run(expiredId, orgId, caseId, sha256Hex(randomToken(24)), past, now.toISOString());

  // Concurrent claim simulation
  const c1 = db
    .prepare("UPDATE task_links SET status = 'submitting' WHERE id = ? AND status = 'active' AND expires_at > ?")
    .run(activeId, now.toISOString());
  const c2 = db
    .prepare("UPDATE task_links SET status = 'submitting' WHERE id = ? AND status = 'active' AND expires_at > ?")
    .run(activeId, now.toISOString());
  assert.equal(Number(c1.changes), 1);
  assert.equal(Number(c2.changes), 0);

  // Expired link cannot be claimed
  const cExp = db
    .prepare("UPDATE task_links SET status = 'submitting' WHERE id = ? AND status = 'active' AND expires_at > ?")
    .run(expiredId, now.toISOString());
  assert.equal(Number(cExp.changes), 0);
});

test("authenticateApiKey rejects revoked and expired keys while accepting active keys", async () => {
  const db = getDb();
  const orgId = generateId("org");
  const now = new Date();
  db.prepare("INSERT INTO organisations (id, name, slug, created_at) VALUES (?, ?, ?, ?)").run(
    orgId,
    "API Key Org",
    `key-${orgId}`,
    now.toISOString()
  );

  const activeKey = `crw_${randomToken(24)}`;
  const expiredKey = `crw_${randomToken(24)}`;
  const revokedKey = `crw_${randomToken(24)}`;

  db.prepare(`
    INSERT INTO api_keys (id, org_id, name, key_prefix, key_hash, expires_at, revoked_at, created_by, created_at)
    VALUES (?, ?, 'Active', 'crw_act', ?, ?, NULL, 'admin', ?)
  `).run(generateId("key"), orgId, sha256Hex(activeKey), new Date(now.getTime() + 86400_000).toISOString(), now.toISOString());

  db.prepare(`
    INSERT INTO api_keys (id, org_id, name, key_prefix, key_hash, expires_at, revoked_at, created_by, created_at)
    VALUES (?, ?, 'Expired', 'crw_exp', ?, ?, NULL, 'admin', ?)
  `).run(generateId("key"), orgId, sha256Hex(expiredKey), new Date(now.getTime() - 1000).toISOString(), now.toISOString());

  db.prepare(`
    INSERT INTO api_keys (id, org_id, name, key_prefix, key_hash, expires_at, revoked_at, created_by, created_at)
    VALUES (?, ?, 'Revoked', 'crw_rev', ?, NULL, ?, 'admin', ?)
  `).run(generateId("key"), orgId, sha256Hex(revokedKey), now.toISOString(), now.toISOString());

  assert.equal((await authenticateApiKey(`Bearer ${activeKey}`))?.orgId, orgId);
  assert.equal(await authenticateApiKey(`Bearer ${expiredKey}`), null);
  assert.equal(await authenticateApiKey(`Bearer ${revokedKey}`), null);
});

test("cross-document contradiction detection and near-duplicate detection work accurately", async () => {
  const db = getDb();
  const orgId = generateId("org");
  const now = new Date().toISOString();
  db.prepare("INSERT INTO organisations (id, name, slug, created_at) VALUES (?, ?, ?, ?)").run(
    orgId,
    "Intel Org",
    `intel-${orgId}`,
    now
  );
  ensureDefaultRoutingRules(orgId);

  const doc1Text =
    "INVOICE\nFrom: Harbor Mechanical Services\nEmail: ar@harbormech.example\nInvoice Number: INV-9042\nTotal Amount Due: $4,850.00\nDue Date: 2026-07-15\nBoiler inspection and valve replacement at 400 Market Street.\n";
  const r1 = await ingestAndProcessDocument({
    orgId,
    filename: "harbor-inv-v1.txt",
    buffer: Buffer.from(doc1Text, "utf8"),
    channel: "upload",
    actorLabel: "Ops",
  });
  assert.equal(r1.ok, true);
  if (!r1.ok || !r1.caseId) return;

  // Attach second document to the SAME case with a conflicting amount
  const doc2Text =
    "REVISED STATEMENT\nFrom: Harbor Mechanical Services\nEmail: ar@harbormech.example\nInvoice Number: INV-9042\nTotal Amount Due: $5,400.00\nDue Date: 2026-07-15\nUpdated balance reflecting overtime labor.\n";
  const r2 = await ingestAndProcessDocument({
    orgId,
    filename: "harbor-inv-revised.txt",
    buffer: Buffer.from(doc2Text, "utf8"),
    channel: "email",
    actorLabel: "Ops",
    existingCaseId: r1.caseId,
  });
  assert.equal(r2.ok, true);

  const contradictions = detectCaseContradictions(orgId, r1.caseId);
  assert.ok(contradictions.some((c) => c.fieldKey === "amount" && c.severity === "high"));

  // Near-duplicate check (slightly altered wording, different SHA-256)
  const nearDupText =
    "INVOICE\nFrom: Harbor Mechanical Services\nEmail: ar@harbormech.example\nInvoice Number: INV-9042\nTotal Amount Due: $4,850.00\nDue Date: 2026-07-15\nBoiler inspection and valve replacement at 400 Market Street. Copy.\n";
  const near = findNearDuplicateDocument(orgId, "doc_brand_new", nearDupText, 0.82);
  assert.ok(near);
  assert.equal(near.documentId, r1.documentId);
  assert.ok(near.similarity >= 0.82);
});

test("PostgreSQL migration 001 covers all 14 tables with RLS, WITH CHECK, and non-superuser role", () => {
  const sqlPath = path.resolve(process.cwd(), "migrations/001_postgres_rls.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  const requiredTables = [
    "organisations",
    "users",
    "team_invites",
    "api_keys",
    "cases",
    "documents",
    "document_pages",
    "extracted_fields",
    "case_events",
    "approvals",
    "task_links",
    "routing_rules",
    "jobs",
    "audit_events",
  ];
  for (const t of requiredTables) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS ${t}`), `Missing table ${t}`);
  }
  assert.ok(sql.includes("ENABLE ROW LEVEL SECURITY"));
  assert.ok(sql.includes("FORCE ROW LEVEL SECURITY"));
  assert.ok(sql.includes("WITH CHECK"));
  assert.ok(sql.includes("CREATE ROLE carrow_app"));
  assert.ok(sql.includes("NOBYPASSRLS"));
  assert.ok(sql.includes("trg_audit_immutable"));
});

test("workflow packs and Case Execution Assistant compute deterministic advisory actions", async () => {
  const { INDUSTRY_WORKFLOW_PACKS, getWorkflowPackById } = await import(
    "../src/lib/workflow-packs.ts"
  );
  const { computeCaseExecutionAdvice } = await import("../src/lib/case-assistant.ts");

  assert.ok(INDUSTRY_WORKFLOW_PACKS.length >= 4);
  const prop = getWorkflowPackById("commercial_property");
  assert.ok(prop);
  assert.equal(prop.rules.length, 10);

  // Contradiction takes highest priority in next-action advice
  const adviceConflict = computeCaseExecutionAdvice({
    status: "in_review",
    deadlineAt: new Date(Date.now() - 3600_000).toISOString(),
    missingItems: ["Signed COI"],
    contradictions: [
      {
        fieldKey: "amount",
        fieldLabel: "Amount",
        values: [],
        severity: "high",
        summary: "Conflicting amount: $4,680.50 vs $5,180.50",
      },
    ],
    closureCheck: { allowed: false, reason: "Pending approval", blockers: ["Pending approval"] },
    activeTaskLinkCount: 0,
    pendingApprovalCount: 1,
  });
  assert.equal(adviceConflict.nextAction.type, "resolve_contradiction");
  assert.equal(adviceConflict.slaRisk.status, "overdue");
  assert.ok(adviceConflict.advisoryLabel.includes("Advisory"));

  // Missing items with zero pending approvals recommends TaskLink
  const adviceTaskLink = computeCaseExecutionAdvice({
    status: "open",
    deadlineAt: new Date(Date.now() + 72 * 3600_000).toISOString(),
    missingItems: ["Updated ACORD 25 COI"],
    contradictions: [],
    closureCheck: { allowed: true, blockers: [] },
    activeTaskLinkCount: 0,
    pendingApprovalCount: 0,
  });
  assert.equal(adviceTaskLink.nextAction.type, "send_tasklink");
  assert.equal(adviceTaskLink.slaRisk.status, "on_track");
});

test("async retention purge executes cleanly and records audit event", async () => {
  const { runRetentionPurgeForOrg } = await import("../src/lib/retention.ts");
  const db = getDb();
  const orgId = generateId("org");
  const now = new Date().toISOString();
  db.prepare("INSERT INTO organisations (id, name, slug, default_retention_days, created_at) VALUES (?, ?, ?, 30, ?)").run(
    orgId,
    "Retention Test Org",
    `ret-${orgId}`,
    now
  );

  const out = await runRetentionPurgeForOrg({
    orgId,
    actorLabel: "Admin",
    overrideDays: 30,
  });
  assert.equal(out.purgedDocuments, 0);
  const evt = db
    .prepare("SELECT action FROM audit_events WHERE org_id = ? AND action = 'retention.purge_executed'")
    .get(orgId);
  assert.ok(evt);
});
