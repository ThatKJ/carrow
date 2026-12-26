import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getDataDir } from "./db";
import { sha256Hex } from "./crypto-core";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB per file
export const MAX_BATCH_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB aggregate per HTTP request

export function checkRequestByteLimit(
  contentLengthHeader: string | null,
  maxBytes: number = MAX_BATCH_UPLOAD_BYTES
): { ok: true } | { ok: false; error: string } {
  if (!contentLengthHeader) return { ok: true };
  const parsed = Number(contentLengthHeader);
  if (Number.isFinite(parsed) && parsed > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `Request payload exceeds ${mb} MB aggregate limit.`,
    };
  }
  return { ok: true };
}

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "message/rfc822",
]);

export function getStorageRoot(): string {
  const root = path.join(getDataDir(), "storage");
  fs.mkdirSync(root, { recursive: true });
  return root;
}

export function sniffMimeType(
  buffer: Buffer,
  filename: string,
  declaredMime?: string
): string | null {
  if (buffer.length === 0) return null;

  // Magic-byte signatures
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // Text / EML check: reject binary null bytes
  const ext = path.extname(filename).toLowerCase();
  if (
    ext === ".txt" ||
    ext === ".eml" ||
    declaredMime === "text/plain" ||
    declaredMime === "message/rfc822"
  ) {
    const sample = buffer.subarray(0, Math.min(4096, buffer.length));
    if (!sample.includes(0)) {
      return ext === ".eml" || declaredMime === "message/rfc822"
        ? "message/rfc822"
        : "text/plain";
    }
  }

  return null;
}

export function validateUploadFile(
  buffer: Buffer,
  filename: string,
  declaredMime?: string
): { ok: true; mimeType: string; sha256: string } | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: "File is empty." };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "File exceeds 20 MB upload limit." };
  }
  const detected = sniffMimeType(buffer, filename, declaredMime);
  if (!detected || !ALLOWED_MIMES.has(detected)) {
    return {
      ok: false,
      error:
        "Unsupported or mismatched file type. Allowed: PDF, PNG, JPG, WEBP, TXT, EML.",
    };
  }
  return { ok: true, mimeType: detected, sha256: sha256Hex(buffer) };
}

export function sanitizeFilename(raw: string): string {
  const base = path.basename(raw || "document").replace(/[^\w.\- ()]/g, "_");
  return base.slice(0, 120) || "document";
}

export function resolveSafeStoragePath(storageKey: string): string {
  const root = path.resolve(getStorageRoot());
  if (!storageKey || storageKey.includes("..") || path.isAbsolute(storageKey)) {
    throw new Error("Invalid storage key");
  }
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error("Storage path traversal blocked");
  }
  return resolved;
}

export function savePrivateBlob(
  orgId: string,
  buffer: Buffer,
  ext: string
): string {
  const safeOrg = orgId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
  const key = path.posix.join(
    safeOrg,
    `${crypto.randomUUID()}${safeExt.startsWith(".") ? safeExt : `.${safeExt}`}`
  );
  const abs = resolveSafeStoragePath(key);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buffer, { mode: 0o600 });
  return key;
}

export function readPrivateBlob(storageKey: string): Buffer {
  return fs.readFileSync(resolveSafeStoragePath(storageKey));
}

export function readPrivateBlobForOrg(orgId: string, storageKey: string): Buffer {
  const safeOrg = orgId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeOrg || !storageKey.startsWith(`${safeOrg}/`)) {
    throw new Error("Cross-tenant storage access blocked");
  }
  return fs.readFileSync(resolveSafeStoragePath(storageKey));
}

export function deletePrivateBlob(storageKey: string): void {
  try {
    const abs = resolveSafeStoragePath(storageKey);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch {
    // ignore missing file during cleanup
  }
}
