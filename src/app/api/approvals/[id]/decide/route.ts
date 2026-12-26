import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEvent } from "@/lib/audit";

const schema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(1500).optional(),
  editedPayload: z.string().max(5000).optional(),
});

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const db = getDb();
  const apr = db
    .prepare("SELECT * FROM approvals WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as
    | {
        id: string;
        case_id: string | null;
        document_id: string | null;
        approval_type: string;
        title: string;
        status: string;
      }
    | undefined;
  if (!apr) return NextResponse.json({ error: "Approval not found." }, { status: 404 });
  if (apr.status !== "pending") {
    return NextResponse.json({ error: "Approval already decided." }, { status: 409 });
  }

  // Strict security rule: only owner or admin can release a security quarantine!
  if (
    apr.approval_type === "security_quarantine" &&
    !["owner", "admin"].includes(user.role)
  ) {
    return NextResponse.json(
      { error: "Only admins or owners can decide security-quarantine items." },
      { status: 403 }
    );
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid decision body." }, { status: 400 });
  }
  const b = parsed.data;
  if (b.decision === "rejected" && (!b.note || b.note.trim().length < 3)) {
    return NextResponse.json(
      { error: "A brief reason is required when rejecting." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE approvals
    SET status = ?, decided_by = ?, decision_note = ?, proposed_payload = COALESCE(?, proposed_payload), decided_at = ?
    WHERE id = ? AND org_id = ?
  `).run(
    b.decision,
    `${user.name} (${user.email})`,
    b.note?.trim() || null,
    b.editedPayload ?? null,
    now,
    id,
    user.orgId
  );

  // Side effects by approval type
  if (apr.approval_type === "security_quarantine" && apr.document_id) {
    db.prepare("UPDATE documents SET status = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
      b.decision === "approved" ? "needs_review" : "failed",
      now,
      apr.document_id,
      user.orgId
    );
  }

  if (apr.case_id) {
    const nextCaseStatus =
      b.decision === "approved"
        ? apr.approval_type === "case_closure"
          ? "closed"
          : "in_review"
        : "in_review";
    db.prepare("UPDATE cases SET status = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
      nextCaseStatus,
      now,
      apr.case_id,
      user.orgId
    );
    db.prepare(`
      INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      generateId("evt"),
      user.orgId,
      apr.case_id,
      b.decision === "approved" ? "approval_approved" : "approval_rejected",
      `Approval ${b.decision}: ${apr.title}`,
      b.note?.trim() || (b.decision === "approved" ? "Approved by human reviewer." : "Rejected."),
      user.id,
      `${user.name} (${user.email})`,
      now
    );
  }

  recordAuditEvent({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
    action: `approval.${b.decision}`,
    entityType: "approval",
    entityId: id,
    payload: {
      approvalType: apr.approval_type,
      title: apr.title,
      note: b.note?.trim() || null,
    },
  });

  return NextResponse.json({ ok: true, status: b.decision });
}
