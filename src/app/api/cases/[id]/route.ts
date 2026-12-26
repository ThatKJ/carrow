import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";
import { isCaseTransitionAllowed, validateCaseClosureAsync } from "@/lib/state-machine";
import { detectCaseContradictionsAsync } from "@/lib/case-intelligence";
import { computeCaseExecutionAdvice } from "@/lib/case-assistant";
import type { CaseStatus } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const data = await withOrgDb(user.orgId, async (db) => {
    const row = await db.get<Record<string, unknown>>(
      "SELECT * FROM cases WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    );
    if (!row) return null;

    const documents = await db.all(
      "SELECT id, filename, mime_type, byte_size, status, document_type, intent, language, overall_confidence, duplicate_of_id, security_flags_json, channel, created_at FROM documents WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC",
      [id, user.orgId]
    );

    const events = await db.all(
      "SELECT * FROM case_events WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC",
      [id, user.orgId]
    );

    const approvals = await db.all(
      "SELECT * FROM approvals WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC",
      [id, user.orgId]
    );

    const taskLinks = await db.all(
      "SELECT id, token_preview, title, instructions, recipient_name, recipient_email, requested_items_json, status, submission_note, submitted_document_id, view_count, expires_at, created_at, submitted_at, revoked_at FROM task_links WHERE case_id = ? AND org_id = ? ORDER BY created_at DESC",
      [id, user.orgId]
    );

    const teamMembers = await db.all(
      "SELECT id, name, email, role FROM users WHERE org_id = ? ORDER BY name ASC",
      [user.orgId]
    );

    const possibleDup = row.possible_duplicate_of_id
      ? await db.get(
          "SELECT id, case_number, title, status FROM cases WHERE id = ? AND org_id = ?",
          [String(row.possible_duplicate_of_id), user.orgId]
        )
      : null;

    const observedFields = await db.all(
      `SELECT f.id, f.document_id, d.filename, f.field_key, f.field_label,
              f.field_value, f.normalized_value, f.confidence, f.page_number, f.human_corrected
       FROM extracted_fields f
       JOIN documents d ON d.id = f.document_id AND d.org_id = f.org_id
       WHERE f.org_id = ? AND d.case_id = ? AND COALESCE(f.normalized_value, f.field_value) IS NOT NULL
       ORDER BY d.created_at DESC, f.created_at ASC
       LIMIT 40`,
      [user.orgId, id]
    );

    const contradictions = await detectCaseContradictionsAsync(db, user.orgId, id);
    const closureCheck = await validateCaseClosureAsync(db, user.orgId, id);
    const assistant = computeCaseExecutionAdvice({
      status: String(row.status),
      deadlineAt: row.deadline_at ? String(row.deadline_at) : null,
      missingItems: JSON.parse(String(row.missing_items_json || "[]")),
      contradictions,
      closureCheck,
      activeTaskLinkCount: taskLinks.filter((t) => String((t as Record<string, unknown>).status) === "active").length,
      pendingApprovalCount: approvals.filter((a) => String((a as Record<string, unknown>).status) === "pending").length,
    });

    return {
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
      assistant,
    };
  });

  if (!data) return NextResponse.json({ error: "Case not found." }, { status: 404 });
  return NextResponse.json(data);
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

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }
  const b = parsed.data;
  const now = new Date().toISOString();

  let normalizedDeadline: string | null | undefined = undefined;
  if (b.deadlineAt !== undefined) {
    if (b.deadlineAt === null || b.deadlineAt === "") {
      normalizedDeadline = null;
    } else {
      const dt = new Date(b.deadlineAt);
      if (Number.isNaN(dt.getTime())) {
        return NextResponse.json({ error: "Invalid deadline date format." }, { status: 400 });
      }
      normalizedDeadline = dt.toISOString();
    }
  }

  const outcome = await withOrgDb(user.orgId, async (db): Promise<{ status: number; body: Record<string, unknown> }> => {
    const existing = await db.get<{
      id: string;
      case_number: string;
      status: CaseStatus;
      department: string;
    }>("SELECT id, case_number, status, department FROM cases WHERE id = ? AND org_id = ?", [
      id,
      user.orgId,
    ]);
    if (!existing) return { status: 404, body: { error: "Case not found." } };

    if (b.ownerUserId !== undefined && b.ownerUserId !== null && b.ownerUserId !== "") {
      const member = await db.get("SELECT id FROM users WHERE id = ? AND org_id = ?", [
        b.ownerUserId,
        user.orgId,
      ]);
      if (!member) {
        return {
          status: 400,
          body: { error: "Assigned owner does not belong to this organisation." },
        };
      }
    }

    if (b.status !== undefined) {
      if (!isCaseTransitionAllowed(existing.status, b.status)) {
        return {
          status: 409,
          body: { error: `Transition from '${existing.status}' to '${b.status}' is not allowed.` },
        };
      }
      if (b.status === "closed" || b.status === "resolved") {
        const check = await validateCaseClosureAsync(db, user.orgId, id);
        if (!check.allowed) {
          return {
            status: 409,
            body: { error: check.reason, blockers: check.blockers },
          };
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

    await db.run(
      `UPDATE cases SET ${updates.join(", ")} WHERE id = ? AND org_id = ?`,
      [...vals, id, user.orgId]
    );

    if (changes.length > 0 || b.completionSummary) {
      await db.run(
        `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId("evt"),
          user.orgId,
          id,
          b.status === "closed" ? "case_closed" : "case_updated",
          b.status === "closed" ? "Case closed" : `Case updated (${changes.join(", ")})`,
          b.completionSummary || null,
          user.id,
          `${user.name} (${user.email})`,
          now,
        ]
      );

      await recordAuditEventAsync(db, {
        orgId: user.orgId,
        actorUserId: user.id,
        actorLabel: `${user.name} (${user.email})`,
        action: b.status === "closed" ? "case.closed" : "case.updated",
        entityType: "case",
        entityId: id,
        payload: { changes, hasCompletionSummary: Boolean(b.completionSummary) },
      });
    }

    return { status: 200, body: { ok: true } };
  });

  return NextResponse.json(outcome.body, { status: outcome.status });
}
