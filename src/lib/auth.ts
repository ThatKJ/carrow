import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { withOrgDb, withSystemDb } from "./runtime-db";
import {
  DEFAULT_SESSION_TTL_SEC,
  sha256Hex,
  signSessionPayload,
  verifySessionToken,
} from "./crypto-core";
import type { SessionUser, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "carrow_session";

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  const parsed = verifySessionToken(token);
  if (!parsed) return null;

  const row = await withSystemDb(async (db) => {
    if (db.dialect === "postgres") {
      return db.get<{
        id: string;
        org_id: string;
        email: string;
        name: string;
        role: UserRole;
        org_name: string;
        org_slug: string;
      }>("SELECT * FROM auth_lookup_session_user(?, ?)", [parsed.uid, parsed.oid]);
    }
    return db.get<{
      id: string;
      org_id: string;
      email: string;
      name: string;
      role: UserRole;
      org_name: string;
      org_slug: string;
    }>(
      `SELECT u.id, u.org_id, u.email, u.name, u.role, o.name as org_name, o.slug as org_slug
       FROM users u
       JOIN organisations o ON o.id = u.org_id
       WHERE u.id = ? AND u.org_id = ?`,
      [parsed.uid, parsed.oid]
    );
  });

  if (!row) return null;
  return {
    id: row.id,
    orgId: row.org_id,
    orgName: row.org_name,
    orgSlug: row.org_slug,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

export async function requireSession(
  allowedRoles?: UserRole[]
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json(
        { error: `Insufficient permissions (requires ${allowedRoles.join(" or ")}).` },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export function attachSessionCookie(
  res: NextResponse,
  userId: string,
  orgId: string
): void {
  const exp = Math.floor(Date.now() / 1000) + DEFAULT_SESSION_TTL_SEC;
  const token = signSessionPayload({ uid: userId, oid: orgId, exp });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: DEFAULT_SESSION_TTL_SEC,
    secure:
      process.env.NODE_ENV === "production" &&
      (process.env.CARROW_APP_URL ?? "").startsWith("https://"),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function authenticateApiKey(
  authHeader: string | null
): Promise<{ orgId: string; keyId: string; name: string } | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const rawKey = authHeader.slice(7).trim();
  if (!rawKey.startsWith("crw_")) return null;
  const hash = sha256Hex(rawKey);

  const row = await withSystemDb(async (db) => {
    if (db.dialect === "postgres") {
      return db.get<{
        id: string;
        org_id: string;
        name: string;
        revoked_at: string | null;
        expires_at: string | null;
      }>("SELECT * FROM auth_lookup_api_key_by_hash(?)", [hash]);
    }
    return db.get<{
      id: string;
      org_id: string;
      name: string;
      revoked_at: string | null;
      expires_at: string | null;
    }>(
      "SELECT id, org_id, name, revoked_at, expires_at FROM api_keys WHERE key_hash = ?",
      [hash]
    );
  });

  if (!row || row.revoked_at) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    return null;
  }

  await withOrgDb(row.org_id, async (db) => {
    await db.run(
      "UPDATE api_keys SET last_used_at = ? WHERE id = ? AND org_id = ?",
      [new Date().toISOString(), row.id, row.org_id]
    );
  });

  return { orgId: row.org_id, keyId: row.id, name: row.name };
}
