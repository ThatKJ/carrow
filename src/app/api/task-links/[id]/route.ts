import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { recordAuditEventAsync } from "@/lib/audit";
import { generateId } from "@/lib/crypto-core";

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const found = await withOrgDb(user.orgId, async (db) => {
    const row = await db.get<{ id: string; case_id: string; title: string; status: string }>(
      "SELECT id, case_id, title, status FROM task_links WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    );
    if (!row) return false;

    const now = new Date().toISOString();
    await db.run(
      "UPDATE task_links SET status = 'revoked', revoked_at = ? WHERE id = ? AND org_id = ?",
      [now, id, user.orgId]
    );
    await db.run(
      `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
       VALUES (?, ?, ?, 'tasklink_revoked', ?, ?, ?, ?, ?)`,
      [
        generateId("evt"),
        user.orgId,
        row.case_id,
        `TaskLink revoked: ${row.title}`,
        `Revoked by ${user.name}.`,
        user.id,
        `${user.name} (${user.email})`,
        now,
      ]
    );
    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "tasklink.revoked",
      entityType: "task_link",
      entityId: id,
    });
    return true;
  });

  if (!found) return NextResponse.json({ error: "TaskLink not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
