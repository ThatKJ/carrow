import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { recordAuditEvent } from "@/lib/audit";
import { generateId } from "@/lib/crypto-core";

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["owner", "admin", "reviewer", "operator"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const { id } = await ctx.params;

  const db = getDb();
  const row = db
    .prepare("SELECT id, case_id, title, status FROM task_links WHERE id = ? AND org_id = ?")
    .get(id, user.orgId) as
    | { id: string; case_id: string; title: string; status: string }
    | undefined;
  if (!row) return NextResponse.json({ error: "TaskLink not found." }, { status: 404 });

  const now = new Date().toISOString();
  db.prepare(
    "UPDATE task_links SET status = 'revoked', revoked_at = ? WHERE id = ? AND org_id = ?"
  ).run(now, id, user.orgId);

  db.prepare(`
    INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
    VALUES (?, ?, ?, 'tasklink_revoked', ?, ?, ?, ?, ?)
  `).run(
    generateId("evt"),
    user.orgId,
    row.case_id,
    `TaskLink revoked: ${row.title}`,
    `Revoked by ${user.name}.`,
    user.id,
    `${user.name} (${user.email})`,
    now
  );

  recordAuditEvent({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
    action: "tasklink.revoked",
    entityType: "task_link",
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
