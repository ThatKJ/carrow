import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { withOrgDb } from "@/lib/runtime-db";
import { generateId, randomToken, sha256Hex } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";

const schema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "reviewer", "operator", "viewer"]),
});

export async function POST(req: NextRequest) {
  const auth = await requireSession(["owner", "admin"]);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide valid email and role." }, { status: 400 });
  }
  const id = generateId("inv");
  const token = randomToken(20);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();

  await withOrgDb(user.orgId, async (db) => {
    await db.run(
      `INSERT INTO team_invites (id, org_id, email, role, token_hash, invited_by, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [
        id,
        user.orgId,
        parsed.data.email.toLowerCase(),
        parsed.data.role,
        sha256Hex(token),
        user.email,
        expiresAt,
        now.toISOString(),
      ]
    );

    await recordAuditEventAsync(db, {
      orgId: user.orgId,
      actorUserId: user.id,
      actorLabel: `${user.name} (${user.email})`,
      action: "team.invite_created",
      entityType: "team_invite",
      entityId: id,
      payload: { email: parsed.data.email.toLowerCase(), role: parsed.data.role },
    });
  });

  return NextResponse.json(
    {
      id,
      email: parsed.data.email.toLowerCase(),
      role: parsed.data.role,
      note: "Email delivery is not configured in local dev; invite record saved for onboarding.",
    },
    { status: 201 }
  );
}
