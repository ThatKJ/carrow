import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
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

  const outcome = withTransaction((): { status: number; body: Record<string, unknown> } => {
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

    if (!apr) {
      return { status: 404, body: { error: "Approval not found." } };
    }
    if (apr.status !== "pending") {
      return { status: 409, body: { error: "Approval already decided." } };
    }

    // Strict security rule: only owner or admin can release a security quarantine
    if (
      apr.approval_type === "security_quarantine" &&
      !["owner", "admin"].includes(user.role)
    ) {
      return {
        status: 403,
        body: { error: "Only admins or owners can decide security-quarantine items." },
      };
    }

    // Atomic conditional update — guarantees single-winner under concurrent requests
    const res = db
      .prepare(`
        UPDATE approvals
        SET status = ?, decided_by = ?, decision_note = ?, proposed_payload = COALESCE(?, proposed_payload), decided_at = ?
        WHERE id = ? AND org_id = ? AND status = 'pending'
      `)
      .run(
        b.decision,
        `${user.name} (${user.email})`,
        b.note?.trim() || null,
        b.editedPayload ?? null,
        now,
        id,
        user.orgId
      );

    if (Number(res.changes) !== 1) {
      return { status: 409, body: { error: "Approval already decided." } };
    }

    if (apr.approval_type === "security_quarantine" && apr.document_id) {
      db.prepare("UPDATE documents SET status = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
        b.decision === "approved" ? "needs_review" : "failed",
        now,
        apr.document_id,
        user.orgId
      );
    }

    if (apr.case_id) {
      // Only auto-close on case_closure approval if no other pending approvals or quarantined docs remain
      let nextCaseStatus = "in_review";
      if (b.decision === "approved" && apr.approval_type === "case_closure") {
        const remainingPending = db
          .prepare(
            "SELECT COUNT(*) as c FROM approvals WHERE case_id = ? AND org_id = ? AND status = 'pending'"
          )
          .get(apr.case_id, user.orgId) as { c: number };
        const quarantined = db
          .prepare(
            "SELECT COUNT(*) as c FROM documents WHERE case_id = ? AND org_id = ? AND status = 'quarantined'"
          )
          .get(apr.case_id, user.orgId) as { c: number };
        if (remainingPending.c === 0 && quarantined.c === 0) {
          nextCaseStatus = "closed";
        }
      }

      if (nextCaseStatus === "closed") {
        db.prepare(
          "UPDATE cases SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ? AND org_id = ?"
        ).run(now, now, apr.case_id, user.orgId);
      } else {
        db.prepare("UPDATE cases SET status = ?, updated_at = ? WHERE id = ? AND org_id = ?").run(
          nextCaseStatus,
          now,
          apr.case_id,
          user.orgId
        );
      }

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

    return { status: 200, body: { ok: true, status: b.decision } };
  });

  return NextResponse.json(outcome.body, { status: outcome.status });
}
