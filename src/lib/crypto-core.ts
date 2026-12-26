import crypto from "node:crypto";

export const DEFAULT_SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

let cachedEphemeralSecret: string | null = null;

export function getSessionSecret(): string {
  const configured = process.env.CARROW_SESSION_SECRET;
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    // Allow local `next start` smoke tests while clearly warning in logs.
    if (!cachedEphemeralSecret) {
      console.warn(
        "[carrow-security] CARROW_SESSION_SECRET not set; using ephemeral in-memory secret."
      );
      cachedEphemeralSecret = crypto.randomBytes(32).toString("hex");
    }
    return cachedEphemeralSecret;
  }
  if (!cachedEphemeralSecret) {
    // Stable across Next.js dev HMR reloads inside the same process.
    const g = globalThis as unknown as { __carrowDevSecret?: string };
    if (!g.__carrowDevSecret) {
      g.__carrowDevSecret = crypto.randomBytes(32).toString("hex");
    }
    cachedEphemeralSecret = g.__carrowDevSecret;
  }
  return cachedEphemeralSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function signSessionPayload(payload: {
  uid: string;
  oid: string;
  exp: number;
}): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null
): { uid: string; oid: string; exp: number } | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as { uid: string; oid: string; exp: number };
    if (!parsed.uid || !parsed.oid || !parsed.exp) return null;
    if (Date.now() / 1000 > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateId(prefix = "id"): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function computeAuditHash(
  prevHash: string,
  event: {
    id: string;
    orgId: string;
    actorLabel: string;
    action: string;
    entityType: string;
    entityId: string;
    payloadJson: string;
    createdAt: string;
  }
): string {
  const canonical = [
    prevHash,
    event.id,
    event.orgId,
    event.actorLabel,
    event.action,
    event.entityType,
    event.entityId,
    event.payloadJson,
    event.createdAt,
  ].join("|");
  return sha256Hex(canonical);
}
