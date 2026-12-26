import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId, randomToken, sha256Hex } from "@/lib/crypto-core";
import { recordAuditEvent } from "@/lib/audit";

const createSchema = z.object({
  name: z.string().min(2).max(60),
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
  const now = new Date().toISOString();

  const db = getDb();
  db.prepare(`
    INSERT INTO api_keys (id, org_id, name, key_prefix, key_hash, scopes, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, 'ingest', ?, ?)
  `).run(id, user.orgId, parsed.data.name.trim(), prefix, hash, user.email, now);

  recordAuditEvent({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
    action: "api_key.created",
    entityType: "api_key",
    entityId: id,
    payload: { name: parsed.data.name.trim(), prefix },
  });

  return NextResponse.json({ id, name: parsed.data.name.trim(), key: plaintext, prefix }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

  const db = getDb();
  db.prepare("UPDATE api_keys SET revoked_at = ? WHERE id = ? AND org_id = ?").run(
    new Date().toISOString(),
    id,
    user.orgId
  );

  recordAuditEvent({
    orgId: user.orgId,
    actorUserId: user.id,
    actorLabel: `${user.name} (${user.email})`,
    action: "api_key.revoked",
    entityType: "api_key",
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
