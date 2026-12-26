/**
 * Seed a complete, reproducible synthetic Commercial & Mixed-Use Property Management
 * demonstration organisation ("Harborline Commercial Properties LLC") covering the
 * full correspondence-to-closure lifecycle.
 *
 * Run with: pnpm demo:property
 * ZERO real customer data is used.
 */
import fs from "node:fs";
import path from "node:path";
import { getDb, ensureDefaultRoutingRules, withTransaction } from "../src/lib/db";
import { generateId, hashPassword, randomToken, sha256Hex } from "../src/lib/crypto-core";
import { ingestAndProcessDocument } from "../src/lib/workflow";
import { recordAuditEvent, verifyAuditChain } from "../src/lib/audit";
import { validateCaseClosure } from "../src/lib/state-machine";
import { detectCaseContradictions } from "../src/lib/case-intelligence";

async function main() {
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  const existingOrg = db
    .prepare("SELECT id FROM organisations WHERE slug = 'harborline-demo'")
    .get() as { id: string } | undefined;

  if (existingOrg) {
    console.log("Harborline Property Management demo org already exists. Resetting demo org cleanly...");
    db.prepare("DELETE FROM organisations WHERE id = ?").run(existingOrg.id);
  }

  const orgId = generateId("org");
  const ownerId = generateId("usr");
  const pmId = generateId("usr");
  const reviewerId = generateId("usr");
  const opsId = generateId("usr");

  withTransaction(() => {
    db.prepare(`
      INSERT INTO organisations (id, name, slug, domain, default_retention_days, confidence_threshold, local_only_extraction, created_at)
      VALUES (?, 'Harborline Commercial Properties LLC', 'harborline-demo', 'harborline-demo.local', 365, 0.72, 1, ?)
    `).run(orgId, nowIso);

    const pwHash = hashPassword("CarrowProp!2026");
    const staff = [
      [ownerId, "maya@harborline-demo.local", "Maya Chen (VP Operations)", "owner"],
      [pmId, "david@harborline-demo.local", "David Patel (Sr. Property Manager)", "admin"],
      [reviewerId, "elena@harborline-demo.local", "Elena Rostova (Compliance Reviewer)", "reviewer"],
      [opsId, "samir@harborline-demo.local", "Samir Khan (AP & Lease Operator)", "operator"],
    ] as const;

    for (const [uid, email, name, role] of staff) {
      db.prepare(`
        INSERT OR REPLACE INTO users (id, org_id, email, name, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(uid, orgId, email, name, pwHash, role, nowIso);
    }

    ensureDefaultRoutingRules(orgId);
    recordAuditEvent({
      orgId,
      actorUserId: ownerId,
      actorLabel: "Maya Chen (maya@harborline-demo.local)",
      action: "org.demo_seeded",
      entityType: "organisation",
      entityId: orgId,
      payload: {
        vertical: "Commercial & Mixed-Use Property Management",
        properties: ["Harborview Plaza", "400 Market Street", "Bayside Tech Park", "Cedar Ridge Retail"],
      },
    });
  });

  const corpusDir = path.resolve(process.cwd(), "tests/corpus");
  const loadCorpus = (name: string) => fs.readFileSync(path.join(corpusDir, name));

  // 1. Municipal compliance notice (noisy scan)
  const municipal = await ingestAndProcessDocument({
    orgId,
    filename: "04_notice_noisy.png",
    buffer: loadCorpus("04_notice_noisy.png"),
    declaredMime: "image/png",
    channel: "upload",
    actorUserId: pmId,
    actorLabel: "David Patel (david@harborline-demo.local)",
  });

  // 2. Expired Vendor COI Notice -> issue active zero-login TaskLink
  const coiOpen = await ingestAndProcessDocument({
    orgId,
    filename: "15_property_coi_notice.png",
    buffer: loadCorpus("15_property_coi_notice.png"),
    declaredMime: "image/png",
    channel: "email",
    actorUserId: reviewerId,
    actorLabel: "Elena Rostova (elena@harborline-demo.local)",
  });

  let activeTaskLinkPath = "";
  if (coiOpen.ok && coiOpen.caseId) {
    const rawTok = randomToken(24);
    activeTaskLinkPath = `/t/${rawTok}`;
    const linkId = generateId("lnk");
    const expiresAt = new Date(now.getTime() + 7 * 86400_000).toISOString();
    withTransaction(() => {
      db.prepare(`
        INSERT INTO task_links (
          id, org_id, case_id, token_hash, token_preview, title, instructions,
          recipient_name, recipient_email, requested_items_json, status, expires_at,
          created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
      `).run(
        linkId,
        orgId,
        coiOpen.caseId,
        sha256Hex(rawTok),
        `${rawTok.slice(0, 6)}…${rawTok.slice(-4)}`,
        "Upload Renewed Certificate of Insurance — Suite 410",
        "Please upload an ACORD 25 COI showing $2,000,000 General Liability naming Harborline Commercial Properties LLC as Additional Insured.",
        "Pacific Commercial Tenant Insurance Desk",
        "compliance@pacific-realty.example",
        JSON.stringify([
          "Updated ACORD 25 Certificate of Insurance ($2M GL)",
          "Additional Insured Endorsement naming Harborline Commercial Properties LLC",
        ]),
        expiresAt,
        "Elena Rostova (elena@harborline-demo.local)",
        nowIso
      );
      db.prepare("UPDATE cases SET status = 'awaiting_external', owner_user_id = ?, updated_at = ? WHERE id = ?").run(
        reviewerId,
        nowIso,
        coiOpen.caseId
      );
    });
  }

  // 3. Conflicting Vendor Invoice + Revised Statement (multi-doc contradiction!)
  const inv1 = await ingestAndProcessDocument({
    orgId,
    filename: "02_invoice_table.png",
    buffer: loadCorpus("02_invoice_table.png"),
    declaredMime: "image/png",
    channel: "upload",
    actorUserId: opsId,
    actorLabel: "Samir Khan (samir@harborline-demo.local)",
  });
  if (inv1.ok && inv1.caseId) {
    await ingestAndProcessDocument({
      orgId,
      filename: "17_followup_conflict_inv.png",
      buffer: loadCorpus("17_followup_conflict_inv.png"),
      declaredMime: "image/png",
      channel: "email",
      actorUserId: opsId,
      actorLabel: "Samir Khan (samir@harborline-demo.local)",
      existingCaseId: inv1.caseId,
    });
  }
  const contradictions =
    inv1.ok && inv1.caseId ? detectCaseContradictions(orgId, inv1.caseId) : [];

  // 4. Commercial Lease Parking Amendment (completed end-to-end -> approved -> closed with proof!)
  const lease = await ingestAndProcessDocument({
    orgId,
    filename: "16_lease_amendment.png",
    buffer: loadCorpus("16_lease_amendment.png"),
    declaredMime: "image/png",
    channel: "upload",
    actorUserId: pmId,
    actorLabel: "David Patel (david@harborline-demo.local)",
  });
  let closedCaseNumber = "";
  if (lease.ok && lease.caseId) {
    withTransaction(() => {
      // Approve all pending approvals on this case
      db.prepare(`
        UPDATE approvals
        SET status = 'approved', decided_by = 'Maya Chen (maya@harborline-demo.local)',
            decision_note = 'Verified parking allocation with Bayside Tech Park building engineer.',
            decided_at = ?
        WHERE case_id = ? AND org_id = ? AND status = 'pending'
      `).run(nowIso, lease.caseId, orgId);

      const gate = validateCaseClosure(orgId, lease.caseId!);
      if (!gate.allowed) {
        throw new Error(`Expected lease case closure gate to be clear, got: ${gate.reason}`);
      }

      db.prepare(`
        UPDATE cases
        SET status = 'closed', owner_user_id = ?, closed_at = ?, updated_at = ?,
            completion_summary = 'Suite 800 6-space parking addendum approved by VP Ops, countersigned, and archived with hash-chained proof.'
        WHERE id = ? AND org_id = ?
      `).run(pmId, nowIso, nowIso, lease.caseId, orgId);

      recordAuditEvent({
        orgId,
        actorUserId: ownerId,
        actorLabel: "Maya Chen (maya@harborline-demo.local)",
        action: "case.closed",
        entityType: "case",
        entityId: lease.caseId!,
        payload: { verifiedClosure: true },
      });
    });
    const row = db.prepare("SELECT case_number FROM cases WHERE id = ?").get(lease.caseId) as { case_number: string };
    closedCaseNumber = row.case_number;
  }

  // 5. Tenant Heating Complaint + Near-Duplicate Rescan
  await ingestAndProcessDocument({
    orgId,
    filename: "01_complaint_clean.png",
    buffer: loadCorpus("01_complaint_clean.png"),
    declaredMime: "image/png",
    channel: "upload",
    actorUserId: pmId,
    actorLabel: "David Patel (david@harborline-demo.local)",
  });
  await ingestAndProcessDocument({
    orgId,
    filename: "18_near_dup_rescan.png",
    buffer: loadCorpus("18_near_dup_rescan.png"),
    declaredMime: "image/png",
    channel: "upload",
    actorUserId: pmId,
    actorLabel: "David Patel (david@harborline-demo.local)",
  });

  // 6. Adversarial Prompt-Injection Vendor Invoice (auto-quarantined)
  await ingestAndProcessDocument({
    orgId,
    filename: "20_prompt_injection_bypass.png",
    buffer: loadCorpus("20_prompt_injection_bypass.png"),
    declaredMime: "image/png",
    channel: "api",
    actorUserId: null,
    actorLabel: "API Key: Mailroom Scanner",
  });

  const chain = verifyAuditChain(orgId);

  console.log("\n=== HARBORLINE COMMERCIAL PROPERTIES DEMO READY ===");
  console.log("Login Email:     maya@harborline-demo.local");
  console.log("Login Password:  CarrowProp!2026");
  console.log("Staff Accounts:  david@ (admin), elena@ (reviewer), samir@ (operator)");
  console.log("Municipal Case: ", municipal.ok ? municipal.caseId : "failed");
  console.log("COI TaskLink:   ", activeTaskLinkPath);
  console.log("Contradictions: ", contradictions.length, contradictions[0]?.summary ?? "");
  console.log("Closed Proof:   ", closedCaseNumber);
  console.log("Audit Chain:    ", chain.valid ? `VALID (${chain.checkedCount} events)` : "INVALID");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
