import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";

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

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 }
    );
  }
  const b = parsed.data;
  const now = new Date().toISOString();
  const aprId = generateId("apr");

  const outcome = await withOrgDb(user.orgId, async (db): Promise<{ status: number; body: Record<string, unknown> }> => {
    const c = await db.get<{ id: string; case_number: string }>(
      "SELECT id, case_number FROM cases WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    );
    if (!c) return { status: 404, body: { error: "Case not found." } };

    if (b.documentId) {
      const ownedDoc = await db.get(
        "SELECT id FROM documents WHERE id = ? AND org_id = ?",
        [b.documentId, user.orgId]
      );
      if (!ownedDoc) {
        return {
          status: 404,
          body: { error: "Referenced document not found in this organisation." },
        };
      }
    }

    await db.run(
      `INSERT INTO approvals (
        id, org_id, case_id, document_id, approval_type, title, proposed_payload,
        rationale, evidence_summary, status, requested_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [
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
        now,
      ]
    );

    await db.run(
      "UPDATE cases SET status = 'awaiting_approval', updated_at = ? WHERE id = ? AND org_id = ?",
      [now, id, user.orgId]
    );

    await db.run(
      `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
       VALUES (?, ?, ?, 'approval_requested', ?, ?, ?, ?, ?)`,
      [
        generateId("evt"),
        user.orgId,
        id,
        `Approval requested: ${b.title}`,
        b.approvalType,
        user.id,
        `${user.name} (${user.email})`,
        now,
      ]
    );

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "approval.requested",
      entityType: "approval",
      entityId: aprId,
      payload: { caseId: id, approvalType: b.approvalType, title: b.title },
    });

    return { status: 201, body: { id: aprId } };
  });

  return NextResponse.json(outcome.body, { status: outcome.status });
}
