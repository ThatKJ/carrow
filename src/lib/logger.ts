/**
 * Structured JSON logger for Carrow.
 * Redacts sensitive fields (tokens, passwords, apiKeys, ocrText) automatically
 * so confidential correspondence or credentials never leak into logs.
 */

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "rawToken",
  "secret",
  "apiKey",
  "authorization",
  "cookie",
  "ocrText",
  "ocr_text",
]);

function sanitize(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = sanitize(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    service: "carrow",
    event,
    ...sanitize(meta),
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
