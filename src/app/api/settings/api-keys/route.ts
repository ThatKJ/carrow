import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { generateId, randomToken, sha256Hex } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";

const createSchema = z.object({
  name: z.string().min(2).max(60),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide an API key name." }, { status: 400 });
  }
  const id = generateId("key");
  const plaintext = `crw_${randomToken(24)}`;
  const prefix = plaintext.slice(0, 12);
  const hash = sha256Hex(plaintext);
  const now = new Date();
  const expiresAt = parsed.data.expiresInDays
    ? new Date(now.getTime() + parsed.data.expiresInDays * 24 * 3600 * 1000).toISOString()
    : null;

  await withOrgDb(user.orgId, async (db) => {
    await db.run(
      `INSERT INTO api_keys (id, org_id, name, key_prefix, key_hash, scopes, expires_at, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, 'ingest', ?, ?, ?)`,
      [id, user.orgId, parsed.data.name.trim(), prefix, hash, expiresAt, user.email, now.toISOString()]
    );

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "api_key.created",
      entityType: "api_key",
      entityId: id,
      payload: { name: parsed.data.name.trim(), prefix, expiresAt },
    });
  });

  return NextResponse.json(
    { id, name: parsed.data.name.trim(), key: plaintext, prefix, expiresAt },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(req: NextRequest) {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

  const revoked = await withOrgDb(user.orgId, async (db) => {
    const res = await db.run(
      "UPDATE api_keys SET revoked_at = ? WHERE id = ? AND org_id = ? AND revoked_at IS NULL",
      [new Date().toISOString(), id, user.orgId]
    );
    if (res.changes !== 1) return false;

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "api_key.revoked",
      entityType: "api_key",
      entityId: id,
    });
    return true;
  });

  if (!revoked) {
    return NextResponse.json({ error: "API key not found or already revoked." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
