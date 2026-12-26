import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { generateId, randomToken, sha256Hex } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";

const schema = z.object({
  title: z.string().min(3).max(140),
  instructions: z.string().max(1200).optional(),
  recipientName: z.string().max(100).optional(),
  recipientEmail: z.string().email().optional().or(z.literal("")),
  requestedItems: z.array(z.string().min(1).max(160)).min(1).max(10),
  expiresInDays: z.number().int().min(1).max(30).default(7),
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
      { error: parsed.error.issues[0]?.message ?? "Invalid TaskLink input." },
      { status: 400 }
    );
  }
  const b = parsed.data;
  const rawToken = randomToken(24);
  const tokenHash = sha256Hex(rawToken);
  const tokenPreview = `${rawToken.slice(0, 6)}…${rawToken.slice(-4)}`;
  const linkId = generateId("lnk");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + b.expiresInDays * 24 * 3600 * 1000
  ).toISOString();

  const found = await withOrgDb(user.orgId, async (db) => {
    const c = await db.get<{ id: string }>(
      "SELECT id FROM cases WHERE id = ? AND org_id = ?",
      [id, user.orgId]
    );
    if (!c) return false;

    await db.run(
      `INSERT INTO task_links (
        id, org_id, case_id, token_hash, token_preview, title, instructions,
        recipient_name, recipient_email, requested_items_json, status, expires_at,
        created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [
        linkId,
        user.orgId,
        id,
        tokenHash,
        tokenPreview,
        b.title.trim(),
        b.instructions ?? null,
        b.recipientName ?? null,
        b.recipientEmail || null,
        JSON.stringify(b.requestedItems),
        expiresAt,
        `${user.name} (${user.email})`,
        now.toISOString(),
      ]
    );

    await db.run(
      "UPDATE cases SET status = 'awaiting_external', updated_at = ? WHERE id = ? AND org_id = ?",
      [now.toISOString(), id, user.orgId]
    );

    await db.run(
      `INSERT INTO case_events (id, org_id, case_id, event_type, title, detail, actor_user_id, actor_label, created_at)
       VALUES (?, ?, ?, 'tasklink_created', ?, ?, ?, ?, ?)`,
      [
        generateId("evt"),
        user.orgId,
        id,
        `External TaskLink created: ${b.title}`,
        `Recipient: ${b.recipientName || b.recipientEmail || "External sender"} · Expires ${expiresAt.slice(0, 10)}`,
        user.id,
        `${user.name} (${user.email})`,
        now.toISOString(),
      ]
    );

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "tasklink.created",
      entityType: "task_link",
      entityId: linkId,
      payload: { caseId: id, tokenPreview, expiresAt, itemsCount: b.requestedItems.length },
    });
    return true;
  });

  if (!found) return NextResponse.json({ error: "Case not found." }, { status: 404 });

  const origin =
    req.headers.get("origin") ||
    process.env.CARROW_APP_URL ||
    "http://localhost:3000";

  return NextResponse.json(
    {
      id: linkId,
      token: rawToken,
      url: `${origin}/t/${rawToken}`,
      path: `/t/${rawToken}`,
      tokenPreview,
      expiresAt,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
