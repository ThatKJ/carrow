import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEvent } from "@/lib/audit";
import { isCaseTransitionAllowed, validateCaseClosure } from "@/lib/state-machine";
import { detectCaseContradictions } from "@/lib/case-intelligence";
import type { CaseStatus } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;
  const db = getDb();

  const row = db
    .prepare("SELECT * FROM cases WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as Record<string, unknown> | undefined;
  if (!row) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const documents = db
    .prepare("SELECT id, filename, mime_type, byte_size, status, document_type, intent, language, overall_confidence, duplicate_of_id, security_flags_json, channel, created_at FROM documents WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC")
    .all(id, user.orgId);

  const events = db
    .prepare("SELECT * FROM case_events WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC")
    .all(id, user.orgId);

  const approvals = db
    .prepare("SELECT * FROM approvals WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC")
    .all(id, user.orgId);

  const taskLinks = db
    .prepare("SELECT id, token_preview, title, instructions, recipient_name, recipient_email, requested_items_json, status, submission_note, submitted_document_id, view_count, expires_at, created_at, submitted_at, revoked_at FROM task_links WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC")
    .all(id, user.orgId);

  const teamMembers = db
    .prepare("SELECT id, name, email, role FROM users WHERE org_id = ? ORDER BY name ASC")
    .all(user.orgId);

  const possibleDup = row.possible_duplicate_of_id
    ? db
        .prepare("SELECT id, case_number, title, status FROM cases WHERE id = ? AND org_id = ?")
        .get(String(row.possible_duplicate_of_id), user.orgId)
    : null;

  const observedFields = db
    .prepare(`
      SELECT f.id, f.document_id, d.filename, f.field_key, f.field_label,
             f.field_value, f.normalized_value, f.confidence, f.page_number, f.human_corrected
      FROM extracted_fields f
      JOIN documents d ON d.id = f.document_id AND d.org_id = f.org_id
      WHERE f.org_id = ? AND d.case_id = ? AND COALESCE(f.normalized_value, f.field_value) IS NOT NULL
      ORDER BY d.created_at DESC, f.rowid ASC
      LIMIT 40
    `)
    .all(user.orgId, id);

  const contradictions = detectCaseContradictions(user.orgId, id);
  const closureCheck = validateCaseClosure(user.orgId, id);

  return NextResponse.json({
    caseItem: row,
    documents,
    events,
    approvals,
    taskLinks,
    teamMembers,
    possibleDup,
    observedFields,
    contradictions,
    closureCheck,
  });
}

const patchSchema = z.object({
  status: z
    .enum(["open", "in_review", "awaiting_external", "awaiting_approval", "resolved", "closed"])
    .optional(),
  priority: z.enum(["low", "normal", "high", "critical"]).optional(),
  department: z.string().min(2).max(40).optional(),
  ownerUserId: z.string().nullable().optional(),
  deadlineAt: z.string().nullable().optional(),
  draftResponse: z.string().max(5000).optional(),
  completionSummary: z.string().max(2000).optional(),
  dismissDuplicate: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;
  const db = getDb();

  const existing = db
    .prepare("SELECT id, case_number, status, department FROM cases WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as { id: string; case_number: string; status: CaseStatus; department: string } | undefined;
  if (!existing) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }
  const b = parsed.data;
  const now = new Date().toISOString();

  // Validate owner belongs to the same organisation (prevent cross-tenant assignment)
  if (b.ownerUserId !== undefined && b.ownerUserId !== null && b.ownerUserId !== "") {
    const member = db
      .prepare("SELECT id FROM users WHERE id = ? AND org_id = ?")
      .get(b.ownerUserId, user.orgId);
    if (!member) {
      return NextResponse.json(
        { error: "Assigned owner does not belong to this organisation." },
        { status: 400 }
      );
    }
  }

  // Validate deadlineAt before conversion
  let normalizedDeadline: string | null | undefined = undefined;
  if (b.deadlineAt !== undefined) {
    if (b.deadlineAt === null || b.deadlineAt === "") {
      normalizedDeadline = null;
    } else {
      const dt = new Date(b.deadlineAt);
      if (Number.isNaN(dt.getTime())) {
        return NextResponse.json(
          { error: "Invalid deadline date format." },
          { status: 400 }
        );
      }
      normalizedDeadline = dt.toISOString();
    }
  }

  // Enforce explicit state machine & server-side closure/approval invariants
  if (b.status !== undefined) {
    if (!isCaseTransitionAllowed(existing.status, b.status)) {
      return NextResponse.json(
        {
          error: `Transition from '${existing.status}' to '${b.status}' is not allowed.`,
        },
        { status: 409 }
      );
    }
    if (b.status === "closed" || b.status === "resolved") {
      const check = validateCaseClosure(user.orgId, id);
      if (!check.allowed) {
        return NextResponse.json(
          { error: check.reason, blockers: check.blockers },
          { status: 409 }
        );
      }
    }
  }

  const updates: string[] = ["updated_at = ?"];
  const vals: (string | null)[] = [now];
  const changes: string[] = [];

  if (b.status !== undefined) {
    updates.push("status = ?");
    vals.push(b.status);
    changes.push(`status -> ${b.status}`);
    if (b.status === "closed") {
      updates.push("closed_at = ?");
      vals.push(now);
    }
  }
  if (b.priority !== undefined) {
    updates.push("priority = ?");
    vals.push(b.priority);
    changes.push(`priority -> ${b.priority}`);
  }
  if (b.department !== undefined) {
    updates.push("department = ?");
    vals.push(b.department);
    changes.push(`department -> ${b.department}`);
  }
  if (b.ownerUserId !== undefined) {
    updates.push("owner_user_id = ?");
    vals.push(b.ownerUserId || null);
    changes.push("owner updated");
  }
  if (normalizedDeadline !== undefined) {
    updates.push("deadline_at = ?");
    vals.push(normalizedDeadline);
    changes.push("deadline updated");
  }
  if (b.draftResponse !== undefined) {
    updates.push("draft_response = ?");
    vals.push(b.draftResponse);
    changes.push("draft response updated");
  }
  if (b.completionSummary !== undefined) {
    updates.push("completion_summary = ?");
    vals.push(b.completionSummary);
  }
  if (b.dismissDuplicate) {
    updates.push("possible_duplicate_of_id = NULL");
    changes.push("duplicate warning dismissed");
  }

  withTransaction(() => {
    db.prepare(`UPDATE cases SET ${updates.join(", ")} WHERE id = ? AND org_id = ?`).run(
      ...vals,
      id,
      user.orgId
    );

    if (changes.length > 0 || b.completionSummary) {
      db.prepare(`
        INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        generateId("evt"),
        user.orgId,
        id,
        b.status === "closed" ? "case_closed" : "case_updated",
        b.status === "closed" ? "Case closed" : `Case updated (${changes.join(", ")})`,
        b.completionSummary || null,
        user.id,
        `${user.name} (${user.email})`,
        now
      );

      recordAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: b.status === "closed" ? "case.closed" : "case.updated",
        entityType: "case",
        entityId: id,
        payload: { changes, hasCompletionSummary: Boolean(b.completionSummary) },
      });
    }
  });

  return NextResponse.json({ ok: true });
}
