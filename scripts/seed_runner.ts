import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getDb, ensureDefaultRoutingRules } from "../src/lib/db.ts";
import { hashPassword, generateId } from "../src/lib/crypto-core.ts";
import { recordAuditEvent } from "../src/lib/audit.ts";
import { ingestAndProcessDocument } from "../src/lib/workflow.ts";

const CORPUS = path.resolve(process.cwd(), "tests/corpus");
if (!fs.existsSync(path.join(CORPUS, "labels.json"))) {
  execFileSync("python3", ["scripts/generate_corpus.py"], { stdio: "inherit" });
}

const db = getDb();
const demoEmail = "maya@northshore-demo.local";
const existing = db
  .prepare("SELECT id, org_id FROM users WHERE email = ?")
  .get(demoEmail) as { id: string; org_id: string } | undefined;

if (existing) {
  console.log("Demo organisation already seeded for", demoEmail, "(skipping).");
  process.exit(0);
}

const orgId = generateId("org");
const ownerId = generateId("usr");
const revId = generateId("usr");
const opId = generateId("usr");
const now = new Date().toISOString();

db.prepare(
  "INSERT INTO organisations (id, name, slug, domain, created_at) VALUES (?, ?, ?, ?, ?)"
).run(orgId, "Northshore Property Ops (Demo)", "northshore-demo", "northshore-demo.local", now);

db.prepare(
  "INSERT INTO users (id, org_id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
).run(ownerId, orgId, demoEmail, "Maya Chen", hashPassword("CarrowDemo!2026"), "owner", now);

db.prepare(
  "INSERT INTO users (id, org_id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
).run(revId, orgId, "david@northshore-demo.local", "David Park", hashPassword("CarrowDemo!2026"), "reviewer", now);

db.prepare(
  "INSERT INTO users (id, org_id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
).run(opId, orgId, "sofia@northshore-demo.local", "Sofia Reyes", hashPassword("CarrowDemo!2026"), "operator", now);

ensureDefaultRoutingRules(orgId);
recordAuditEvent({
  orgId,
  actorUserId: ownerId,
  actorLabel: "Maya Chen (maya@northshore-demo.local)",
  action: "org.created",
  entityType: "organisation",
  entityId: orgId,
  payload: { seeded: true, note: "Synthetic demo workspace" },
});

const sampleFiles = [
  "01_complaint_clean.png",
  "02_invoice_table.png",
  "03_claim_rotated.png",
  "05_handwritten_note.png",
  "06_multipage_claim.pdf",
  "07_stamped_legal_notice.png",
  "08_german_rechnung.png",
  "11_missing_fields_claim.png",
  "13_prompt_injection_attack.pdf",
];

for (const file of sampleFiles) {
  const full = path.join(CORPUS, file);
  const buf = fs.readFileSync(full);
  const mime = file.endsWith(".pdf") ? "application/pdf" : "image/png";
  const out = await ingestAndProcessDocument({
    orgId,
    filename: file,
    buffer: buf,
    declaredMime: mime,
    channel: "batch",
    actorUserId: ownerId,
    actorLabel: "Maya Chen (maya@northshore-demo.local)",
    mode: "carrow_hybrid",
  });
  console.log("Seeded:", file, "->", out.ok ? `${out.status} (case ${out.caseId})` : out.error);
}

console.log("\nDone! Demo credentials: maya@northshore-demo.local / CarrowDemo!2026");
