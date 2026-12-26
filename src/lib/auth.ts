import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "./db";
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

  const db = getDb();
  const row = db
    .prepare(`
      SELECT u.id, u.org_id, u.email, u.name, u.role, o.name as org_name, o.slug as org_slug
      FROM users u
      JOIN organisations o ON o.id = u.org_id
      WHERE u.id = ? AND u.org_id = ?
    `)
    .get(parsed.uid, parsed.oid) as
    | {
        id: string;
        org_id: string;
        email: string;
        name: string;
        role: UserRole;
        org_name: string;
        org_slug: string;
      }
    | undefined;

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

export function authenticateApiKey(
  authHeader: string | null
): { orgId: string; keyId: string; name: string } | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const rawKey = authHeader.slice(7).trim();
  if (!rawKey.startsWith("crw_")) return null;
  const hash = sha256Hex(rawKey);
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, org_id, name, revoked_at, expires_at FROM api_keys WHERE key_hash = ?"
    )
    .get(hash) as
    | {
        id: string;
        org_id: string;
        name: string;
        revoked_at: string | null;
        expires_at: string | null;
      }
    | undefined;
  if (!row || row.revoked_at) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    return null;
  }
  db.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    row.id
  );
  return { orgId: row.org_id, keyId: row.id, name: row.name };
}
