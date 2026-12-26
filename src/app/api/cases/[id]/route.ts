import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEvent } from "@/lib/audit";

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

  return NextResponse.json({
    caseItem: row,
    documents,
    events,
    approvals,
    taskLinks,
    teamMembers,
    possibleDup,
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
    .get(id, user.orgId) as { id: string; case_number: string; status: string; department: string } | undefined;
  if (!existing) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }
  const b = parsed.data;
  const now = new Date().toISOString();

  // Check quarantine block before allowing closure
  if (b.status === "closed" || b.status === "resolved") {
    const quarantined = db
      .prepare("SELECT COUNT(*) as c FROM documents WHERE case_id = ? AND org_id = ? AND status = 'quarantined'")
      .get(id, user.orgId) as { c: number };
    if (quarantined.c > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot resolve or close a case with security-quarantined documents. Clear quarantine in Approvals first.",
        },
        { status: 409 }
      );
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
    vals.push(b.ownerUserId);
    changes.push("owner updated");
  }
  if (b.deadlineAt !== undefined) {
    updates.push("deadline_at = ?");
    vals.push(b.deadlineAt ? new Date(b.deadlineAt).toISOString() : null);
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

  return NextResponse.json({ ok: true });
}
