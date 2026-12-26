import { getDb } from "./db";
import type { RuntimeDbClient } from "./runtime-db";

function formatCurrencyIfMatched(raw: string): string {
  const m = raw.match(/^(USD|EUR|GBP|INR)\s+([0-9]+(?:\.[0-9]+)?)$/i);
  if (!m) return raw;
  const num = Number(m[2]);
  if (!Number.isFinite(num)) return raw;
  const sym =
    m[1].toUpperCase() === "USD"
      ? "$"
      : m[1].toUpperCase() === "EUR"
        ? "€"
        : m[1].toUpperCase() === "GBP"
          ? "£"
          : "₹";
  return `${sym}${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function findNearDuplicateDocumentAsync(
  db: RuntimeDbClient,
  orgId: string,
  excludeDocId: string,
  ocrText: string,
  threshold = 0.82
): Promise<{ documentId: string; caseId: string | null; similarity: number } | null> {
  const targetTokens = tokenizeForSimilarity(ocrText);
  if (targetTokens.size < 12) return null;

  const candidates = await db.all<{
    id: string;
    case_id: string | null;
    ocr_text: string;
  }>(
    "SELECT id, case_id, ocr_text FROM documents WHERE org_id = ? AND id != ? AND ocr_text IS NOT NULL AND length(ocr_text) > 40 ORDER BY created_at DESC LIMIT 100",
    [orgId, excludeDocId]
  );

  let best: { documentId: string; caseId: string | null; similarity: number } | null = null;
  for (const c of candidates) {
    const sim = jaccardSimilarity(targetTokens, tokenizeForSimilarity(c.ocr_text));
    if (sim >= threshold && (!best || sim > best.similarity)) {
      best = {
        documentId: c.id,
        caseId: c.case_id,
        similarity: Number(sim.toFixed(3)),
      };
    }
  }
  return best;
}

export async function detectCaseContradictionsAsync(
  db: RuntimeDbClient,
  orgId: string,
  caseId: string
): Promise<CaseContradiction[]> {
  const rows = await db.all<{
    field_key: string;
    field_label: string;
    val: string;
    document_id: string;
    filename: string;
  }>(
    `SELECT f.field_key, f.field_label, COALESCE(f.normalized_value, f.field_value) as val,
            f.document_id, d.filename
     FROM extracted_fields f
     JOIN documents d ON d.id = f.document_id AND d.org_id = f.org_id
     WHERE f.org_id = ? AND d.case_id = ?
       AND f.field_key IN ('amount', 'deadline_date', 'reference_number')
       AND COALESCE(f.normalized_value, f.field_value) IS NOT NULL
       AND trim(COALESCE(f.normalized_value, f.field_value)) != ''
     ORDER BY d.created_at ASC`,
    [orgId, caseId]
  );

  const byKey = new Map<
    string,
    { label: string; entries: Array<{ documentId: string; filename: string; value: string; norm: string }> }
  >();

  for (const r of rows) {
    const norm = r.val.trim().toUpperCase().replace(/\s+/g, " ");
    const group = byKey.get(r.field_key) ?? { label: r.field_label, entries: [] };
    if (!group.entries.some((e) => e.documentId === r.document_id && e.norm === norm)) {
      group.entries.push({
        documentId: r.document_id,
        filename: r.filename,
        value: r.val.trim(),
        norm,
      });
    }
    byKey.set(r.field_key, group);
  }

  const contradictions: CaseContradiction[] = [];
  for (const [fieldKey, group] of byKey.entries()) {
    const distinctNorms = new Set(group.entries.map((e) => e.norm));
    if (distinctNorms.size > 1) {
      contradictions.push({
        fieldKey,
        fieldLabel: group.label,
        values: group.entries.map((e) => ({
          documentId: e.documentId,
          filename: e.filename,
          value: e.value,
        })),
        severity: fieldKey === "amount" || fieldKey === "deadline_date" ? "high" : "warning",
        summary: `Conflicting ${group.label.toLowerCase()} across case documents: ${group.entries
          .map((e) => `${formatCurrencyIfMatched(e.value)} (${e.filename})`)
          .join(" vs. ")}.`,
      });
    }
  }
  return contradictions;
}

export interface CaseContradiction {
  fieldKey: string;
  fieldLabel: string;
  values: Array<{
    documentId: string;
    filename: string;
    value: string;
  }>;
  severity: "warning" | "high";
  summary: string;
}

/**
 * Tokenizes OCR text into normalized significant word shingles for
 * near-duplicate detection across rescanned / slightly altered copies.
 */
export function tokenizeForSimilarity(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(tokens);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Finds the closest near-duplicate document in the same org (excluding exact SHA-256
 * matches already handled separately) when Jaccard token overlap >= threshold.
 */
export function findNearDuplicateDocument(
  orgId: string,
  excludeDocId: string,
  ocrText: string,
  threshold = 0.82
): { documentId: string; caseId: string | null; similarity: number } | null {
  const targetTokens = tokenizeForSimilarity(ocrText);
  if (targetTokens.size < 12) return null;

  const db = getDb();
  const candidates = db
    .prepare(
      "SELECT id, case_id, ocr_text FROM documents WHERE org_id = ? AND id != ? AND ocr_text IS NOT NULL AND length(ocr_text) > 40 ORDER BY created_at DESC LIMIT 100"
    )
    .all(orgId, excludeDocId) as Array<{
    id: string;
    case_id: string | null;
    ocr_text: string;
  }>;

  let best: { documentId: string; caseId: string | null; similarity: number } | null = null;
  for (const c of candidates) {
    const sim = jaccardSimilarity(targetTokens, tokenizeForSimilarity(c.ocr_text));
    if (sim >= threshold && (!best || sim > best.similarity)) {
      best = {
        documentId: c.id,
        caseId: c.case_id,
        similarity: Number(sim.toFixed(3)),
      };
    }
  }
  return best;
}

/**
 * Scans all extracted fields across documents belonging to a single case and
 * detects conflicting values on critical business fields (amount, deadline_date,
 * reference_number). Clearly separates observed facts across source documents.
 */
export function detectCaseContradictions(
  orgId: string,
  caseId: string
): CaseContradiction[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT f.field_key, f.field_label, COALESCE(f.normalized_value, f.field_value) as val,
             f.document_id, d.filename
      FROM extracted_fields f
      JOIN documents d ON d.id = f.document_id AND d.org_id = f.org_id
      WHERE f.org_id = ? AND d.case_id = ?
        AND f.field_key IN ('amount', 'deadline_date', 'reference_number')
        AND COALESCE(f.normalized_value, f.field_value) IS NOT NULL
        AND trim(COALESCE(f.normalized_value, f.field_value)) != ''
      ORDER BY d.created_at ASC
    `)
    .all(orgId, caseId) as Array<{
    field_key: string;
    field_label: string;
    val: string;
    document_id: string;
    filename: string;
  }>;

  const byKey = new Map<
    string,
    { label: string; entries: Array<{ documentId: string; filename: string; value: string; norm: string }> }
  >();

  for (const r of rows) {
    const norm = r.val.trim().toUpperCase().replace(/\s+/g, " ");
    const group = byKey.get(r.field_key) ?? { label: r.field_label, entries: [] };
    // Avoid duplicating identical doc+value pairs
    if (!group.entries.some((e) => e.documentId === r.document_id && e.norm === norm)) {
      group.entries.push({
        documentId: r.document_id,
        filename: r.filename,
        value: r.val.trim(),
        norm,
      });
    }
    byKey.set(r.field_key, group);
  }

  const contradictions: CaseContradiction[] = [];
  for (const [fieldKey, group] of byKey.entries()) {
    const distinctNorms = new Set(group.entries.map((e) => e.norm));
    if (distinctNorms.size > 1) {
      contradictions.push({
        fieldKey,
        fieldLabel: group.label,
        values: group.entries.map((e) => ({
          documentId: e.documentId,
          filename: e.filename,
          value: e.value,
        })),
        severity: fieldKey === "amount" || fieldKey === "deadline_date" ? "high" : "warning",
        summary: `Conflicting ${group.label.toLowerCase()} across case documents: ${group.entries
          .map((e) => `${formatCurrencyIfMatched(e.value)} (${e.filename})`)
          .join(" vs. ")}.`,
      });
    }
  }

  return contradictions;
}
