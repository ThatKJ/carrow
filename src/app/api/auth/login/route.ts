import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withOrgDb, withSystemDb } from "@/lib/runtime-db";
import { attachSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto-core";
import { recordAuditEventAsync } from "@/lib/audit";
import { enforceDistributedRateLimit } from "@/lib/distributed-rate-limit";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const limited = await enforceDistributedRateLimit(req, "auth:login", 15, 5 * 60_000);
  if (limited) return limited;

  try {
    const body = schema.parse(await req.json());
    const email = body.email.toLowerCase().trim();

    const row = await withSystemDb(async (db) => {
      if (db.dialect === "postgres") {
        return db.get<{
          id: string;
          org_id: string;
          email: string;
          name: string;
          password_hash: string;
          role: string;
          org_name: string;
          org_slug: string;
        }>("SELECT * FROM auth_lookup_user_by_email(?)", [email]);
      }
      return db.get<{
        id: string;
        org_id: string;
        email: string;
        name: string;
        password_hash: string;
        role: string;
        org_name: string;
        org_slug: string;
      }>(
        `SELECT u.id, u.org_id, u.email, u.name, u.password_hash, u.role, o.name as org_name, o.slug as org_slug
         FROM users u
         JOIN organisations o ON o.id = u.org_id
         WHERE u.email = ?`,
        [email]
      );
    });

    if (!row || !verifyPassword(body.password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await withOrgDb(row.org_id, async (db) => {
      await recordAuditEventAsync(db, {
        orgId: row.org_id,
        actorUserId: row.id,
        actorLabel: `${row.name} (${row.email})`,
        action: "auth.login",
        entityType: "user",
        entityId: row.id,
      });
    });

    const res = NextResponse.json({
      user: {
        id: row.id,
        orgId: row.org_id,
        orgName: row.org_name,
        orgSlug: row.org_slug,
        email: row.email,
        name: row.name,
        role: row.role,
      },
    });
    attachSessionCookie(res, row.id, row.org_id);
    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid credentials payload." }, { status: 400 });
    }
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
