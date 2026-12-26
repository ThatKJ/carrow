import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto-core";
import { recordAuditEvent } from "@/lib/audit";

const schema = z.object({
  title: z.string().min(2).max(160),
  detail: z.string().max(2000).optional(),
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
  const exists = db
    .prepare("SELECT id FROM cases WHERE id = ? AND org_id = ?")
    .get(id, user.orgId);
  if (!exists) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid note." }, { status: 400 });

  const now = new Date().toISOString();
  const evtId = generateId("evt");
  db.prepare(`
    INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
    VALUES (?, ?, ?, 'note', ?, ?, ?, ?, ?)
  `).run(evtId, user.orgId, id, parsed.data.title, parsed.data.detail ?? null, user.id, `${user.name} (${user.email})`, now);
  db.prepare("UPDATE cases SET updated_at = ? WHERE id = ? AND org_id = ?").run(now, id, user.orgId);

  recordAuditEvent({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
    action: "case.note_added",
    entityType: "case",
    entityId: id,
    payload: { title: parsed.data.title },
  });

  return NextResponse.json({ id: evtId }, { status: 201 });
}
