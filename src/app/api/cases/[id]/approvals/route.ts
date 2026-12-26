import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEvent } from "@/lib/audit";

const schema = z.object({
  approvalType: z
    .enum(["outbound_response", "high_risk_action", "security_quarantine", "case_closure"])
    .default("outbound_response"),
  title: z.string().min(3).max(160),
  proposedPayload: z.string().min(3).max(5000),
  rationale: z.string().max(1000).optional(),
  documentId: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const db = getDb();
  const c = db
    .prepare("SELECT id, case_number FROM cases WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as { id: string; case_number: string } | undefined;
  if (!c) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  const b = parsed.data;
  if (b.documentId) {
    const ownedDoc = db
      .prepare("SELECT id FROM documents WHERE id = ? AND org_id = ?")
      .get(b.documentId, user.orgId);
    if (!ownedDoc) {
      return NextResponse.json(
        { error: "Referenced document not found in this organisation." },
        { status: 404 }
      );
    }
  }

  const now = new Date().toISOString();
  const aprId = generateId("apr");

  withTransaction(() => {
    db.prepare(`
      INSERT INTO approvals (
        id, org_id, case_id, document_id, approval_type, title, proposed_payload,
        rationale, evidence_summary, status, requested_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(
      aprId,
      user.orgId,
      id,
      b.documentId ?? null,
      b.approvalType,
      b.title,
      b.proposedPayload,
      b.rationale ?? "Submitted for mandatory human review before execution.",
      `Case ${c.case_number}`,
      `${user.name} (${user.email})`,
      now
    );

    db.prepare("UPDATE cases SET status = 'awaiting_approval', updated_at = ? WHERE id = ? AND org_id = ?").run(
      now,
      id,
      user.orgId
    );
    db.prepare(`
      INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
      VALUES (?, ?, ?, 'approval_requested', ?, ?, ?, ?, ?)
    `).run(
      generateId("evt"),
      user.orgId,
      id,
      `Approval requested: ${b.title}`,
      b.approvalType,
      user.id,
      `${user.name} (${user.email})`,
      now
    );

    recordAuditEvent({
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "approval.requested",
      entityType: "approval",
      entityId: aprId,
      payload: { caseId: id, approvalType: b.approvalType, title: b.title },
    });
  });

  return NextResponse.json({ id: aprId }, { status: 201 });
}
