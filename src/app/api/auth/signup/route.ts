import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  withOrgDb,
  withSystemDb,
  ensureDefaultRoutingRulesAsync,
} from "@/lib/runtime-db";
import { attachSessionCookie } from "@/lib/auth";
import { generateId, hashPassword } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";
import { enforceDistributedRateLimit } from "@/lib/distributed-rate-limit";

const schema = z.object({
  orgName: z.string().min(2).max(80),
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const limited = await enforceDistributedRateLimit(req, "auth:signup", 10, 15 * 60_000);
  if (limited) return limited;

  try {
    const body = schema.parse(await req.json());
    const email = body.email.toLowerCase().trim();

    const exists = await withSystemDb(async (db) => {
      if (db.dialect === "postgres") {
        const r = await db.get<{ auth_email_exists: number }>(
          "SELECT auth_email_exists(?)",
          [email]
        );
        return Boolean(r?.auth_email_exists);
      }
      const r = await db.get<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
      return Boolean(r);
    });

    if (exists) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const orgId = generateId("org");
    const userId = generateId("usr");
    const baseSlug = body.orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    const slug = `${baseSlug || "org"}-${orgId.slice(-4)}`;
    const now = new Date().toISOString();

    await withOrgDb(orgId, async (db) => {
      await db.run(
        "INSERT INTO organisations (id, name, slug, created_at) VALUES (?, ?, ?, ?)",
        [orgId, body.orgName.trim(), slug, now]
      );

      await db.run(
        `INSERT INTO users (id, org_id, email, name, password_hash, role, created_at)
         VALUES (?, ?, ?, ?, ?, 'owner', ?)`,
        [userId, orgId, email, body.name.trim(), hashPassword(body.password), now]
      );

      await ensureDefaultRoutingRulesAsync(db, orgId);

      await recordAuditEventAsync(db, {
        orgId,
        actorUserId: userId,
        actorLabel: `${body.name.trim()} (${email})`,
        action: "org.created",
        entityType: "organisation",
        entityId: orgId,
        payload: { orgName: body.orgName.trim(), slug },
      });
    });

    const res = NextResponse.json(
      {
        user: {
          id: userId,
          orgId,
          orgName: body.orgName.trim(),
          orgSlug: slug,
          email,
          name: body.name.trim(),
          role: "owner",
        },
      },
      { status: 201 }
    );
    attachSessionCookie(res, userId, orgId);
    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid input." },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Signup failed." }, { status: 500 });
  }
}
