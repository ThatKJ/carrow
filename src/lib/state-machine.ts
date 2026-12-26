import { getDb } from "./db";
import type { RuntimeDbClient } from "./runtime-db";
import type { CaseStatus } from "./types";

export async function validateCaseClosureAsync(
  db: RuntimeDbClient,
  orgId: string,
  caseId: string
): Promise<ClosureValidationResult> {
  const blockers: string[] = [];

  const quarantined = await db.get<{ c: string | number }>(
    "SELECT COUNT(*) as c FROM documents WHERE case_id = ? AND org_id = ? AND status = 'quarantined'",
    [caseId, orgId]
  );
  if (Number(quarantined?.c ?? 0) > 0) {
    blockers.push(
      `${quarantined?.c} security-quarantined document(s) must be cleared in Approvals before closing.`
    );
  }

  const pendingApprovals = await db.get<{ c: string | number }>(
    "SELECT COUNT(*) as c FROM approvals WHERE case_id = ? AND org_id = ? AND status = 'pending'",
    [caseId, orgId]
  );
  if (Number(pendingApprovals?.c ?? 0) > 0) {
    blockers.push(
      `${pendingApprovals?.c} pending approval(s) must be decided before resolving or closing this case.`
    );
  }

  const reqCond = db.dialect === "postgres" ? "rr.requires_approval = TRUE" : "rr.requires_approval = 1";
  const requiredIntents = await db.all<{ intent: string }>(
    `SELECT DISTINCT d.intent
     FROM documents d
     JOIN routing_rules rr ON rr.org_id = d.org_id AND rr.intent = d.intent
     WHERE d.case_id = ? AND d.org_id = ? AND ${reqCond}`,
    [caseId, orgId]
  );

  if (requiredIntents.length > 0) {
    const approvedCount = await db.get<{ c: string | number }>(
      "SELECT COUNT(*) as c FROM approvals WHERE case_id = ? AND org_id = ? AND status = 'approved'",
      [caseId, orgId]
    );
    if (Number(approvedCount?.c ?? 0) === 0) {
      blockers.push(
        `Policy requires at least one human approval for intent (${requiredIntents
          .map((r) => r.intent.replace(/_/g, " "))
          .join(", ")}) before closing.`
      );
    }
  }

  if (blockers.length > 0) {
    return { allowed: false, reason: blockers[0], blockers };
  }
  return { allowed: true, blockers: [] };
}

const ALLOWED_CASE_TRANSITIONS: Record<CaseStatus, ReadonlySet<CaseStatus>> = {
  open: new Set(["open", "in_review", "awaiting_external", "awaiting_approval", "resolved", "closed"]),
  in_review: new Set(["open", "in_review", "awaiting_external", "awaiting_approval", "resolved", "closed"]),
  awaiting_external: new Set(["in_review", "awaiting_external", "awaiting_approval", "resolved", "closed"]),
  awaiting_approval: new Set(["in_review", "awaiting_external", "awaiting_approval", "resolved", "closed"]),
  resolved: new Set(["in_review", "resolved", "closed"]),
  closed: new Set(["in_review", "closed"]),
};

export function isCaseTransitionAllowed(from: CaseStatus, to: CaseStatus): boolean {
  const allowed = ALLOWED_CASE_TRANSITIONS[from];
  return Boolean(allowed && allowed.has(to));
}

export interface ClosureValidationResult {
  allowed: boolean;
  reason?: string;
  blockers: string[];
}

/**
 * Server-side enforcement of case closure / resolution invariants:
 * 1. Zero quarantined documents linked to the case.
 * 2. Zero pending approvals remaining on the case.
 * 3. If the routing rule for any linked document's intent requires approval,
 *    at least one approved approval must exist for this case.
 */
export function validateCaseClosure(
  orgId: string,
  caseId: string
): ClosureValidationResult {
  const db = getDb();
  const blockers: string[] = [];

  const quarantined = db
    .prepare(
      "SELECT COUNT(*) as c FROM documents WHERE case_id = ? AND org_id = ? AND status = 'quarantined'"
    )
    .get(caseId, orgId) as { c: number };
  if (quarantined.c > 0) {
    blockers.push(
      `${quarantined.c} security-quarantined document(s) must be cleared in Approvals before closing.`
    );
  }

  const pendingApprovals = db
    .prepare(
      "SELECT COUNT(*) as c FROM approvals WHERE case_id = ? AND org_id = ? AND status = 'pending'"
    )
    .get(caseId, orgId) as { c: number };
  if (pendingApprovals.c > 0) {
    blockers.push(
      `${pendingApprovals.c} pending approval(s) must be decided before resolving or closing this case.`
    );
  }

  // Check if any linked document's routing rule mandates approval and none was ever approved
  const requiredIntents = db
    .prepare(`
      SELECT DISTINCT d.intent
      FROM documents d
      JOIN routing_rules rr ON rr.org_id = d.org_id AND rr.intent = d.intent
      WHERE d.case_id = ? AND d.org_id = ? AND rr.requires_approval = 1
    `)
    .all(caseId, orgId) as Array<{ intent: string }>;

  if (requiredIntents.length > 0) {
    const approvedCount = db
      .prepare(
        "SELECT COUNT(*) as c FROM approvals WHERE case_id = ? AND org_id = ? AND status = 'approved'"
      )
      .get(caseId, orgId) as { c: number };
    if (approvedCount.c === 0) {
      blockers.push(
        `Policy requires at least one human approval for intent (${requiredIntents
          .map((r) => r.intent.replace(/_/g, " "))
          .join(", ")}) before closing.`
      );
    }
  }

  if (blockers.length > 0) {
    return {
      allowed: false,
      reason: blockers[0],
      blockers,
    };
  }
  return { allowed: true, blockers: [] };
}
