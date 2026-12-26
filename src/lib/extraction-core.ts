import type {
  BoundingBox,
  ExtractionFieldDraft,
  Priority,
} from "./types";

export interface TsvWord {
  text: string;
  conf: number; // 0..1
  x: number;
  y: number;
  w: number;
  h: number;
  lineNum: number;
  blockNum: number;
}

export function parseTesseractTsv(tsv: string): {
  words: TsvWord[];
  pageWidth: number;
  pageHeight: number;
  avgConfidence: number;
  text: string;
} {
  const lines = tsv.split(/\r?\n/);
  const words: TsvWord[] = [];
  let pageWidth = 1200;
  let pageHeight = 1600;
  const lineBuckets = new Map<string, string[]>();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split("\t");
    if (cols.length < 12) continue;
    const level = Number(cols[0]);
    const blockNum = Number(cols[2]);
    const parNum = Number(cols[3]);
    const lineNum = Number(cols[4]);
    const left = Number(cols[6]);
    const top = Number(cols[7]);
    const width = Number(cols[8]);
    const height = Number(cols[9]);
    const rawConf = Number(cols[10]);
    const text = cols.slice(11).join("\t").trim();

    if (level === 1 && width > 0 && height > 0) {
      pageWidth = width;
      pageHeight = height;
    } else if (level === 5 && text.length > 0 && rawConf >= 0) {
      const conf = Math.max(0, Math.min(1, rawConf / 100));
      words.push({ text, conf, x: left, y: top, w: width, h: height, lineNum, blockNum });
      const key = `${blockNum}:${parNum}:${lineNum}`;
      const bucket = lineBuckets.get(key) ?? [];
      bucket.push(text);
      lineBuckets.set(key, bucket);
    }
  }

  const avgConfidence =
    words.length > 0
      ? words.reduce((acc, w) => acc + w.conf, 0) / words.length
      : 0;

  const text = Array.from(lineBuckets.values())
    .map((ws) => ws.join(" "))
    .join("\n");

  return { words, pageWidth, pageHeight, avgConfidence, text };
}

function normToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function locateSpanBbox(
  span: string | null,
  words: TsvWord[]
): { bbox: BoundingBox | null; confidence: number } {
  if (!span || words.length === 0) return { bbox: null, confidence: 0 };
  const targetTokens = span
    .split(/\s+/)
    .map(normToken)
    .filter((t) => t.length > 0);
  if (targetTokens.length === 0) return { bbox: null, confidence: 0 };

  const wordTokens = words.map((w) => normToken(w.text));

  // Best sliding window match
  let bestStart = -1;
  let bestLen = 0;
  let bestScore = 0;

  for (let i = 0; i < wordTokens.length; i++) {
    if (!wordTokens[i]) continue;
    if (
      wordTokens[i] === targetTokens[0] ||
      wordTokens[i].includes(targetTokens[0]) ||
      targetTokens[0].includes(wordTokens[i])
    ) {
      let matched = 0;
      const winLen = Math.min(targetTokens.length + 2, wordTokens.length - i);
      for (const tt of targetTokens) {
        for (let j = i; j < i + winLen; j++) {
          const wt = wordTokens[j];
          if (wt && (wt === tt || wt.includes(tt) || tt.includes(wt))) {
            matched++;
            break;
          }
        }
      }
      const score = matched / targetTokens.length;
      if (score > bestScore) {
        bestScore = score;
        bestStart = i;
        bestLen = Math.min(targetTokens.length, wordTokens.length - i);
      }
      if (score === 1) break;
    }
  }

  if (bestStart === -1 || bestScore < 0.5) {
    return { bbox: null, confidence: 0 };
  }

  const slice = words.slice(bestStart, bestStart + bestLen);
  const x1 = Math.min(...slice.map((w) => w.x));
  const y1 = Math.min(...slice.map((w) => w.y));
  const x2 = Math.max(...slice.map((w) => w.x + w.w));
  const y2 = Math.max(...slice.map((w) => w.y + w.h));
  const avgConf = slice.reduce((a, w) => a + w.conf, 0) / slice.length;

  return {
    bbox: { x: x1, y: y1, w: Math.max(8, x2 - x1), h: Math.max(8, y2 - y1) },
    confidence: avgConf,
  };
}

export function detectLanguage(text: string): string {
  const lower = ` ${text.toLowerCase()} `;
  const scores: Record<string, number> = { en: 0, de: 0, fr: 0, es: 0 };
  const dict: Record<string, string[]> = {
    en: [
      " the ", " and ", " please ", " invoice ", " claim ", " dear ", " payment ",
      " notice ", " deadline ", " attached ", " for ", " with ", " to ", " by ",
      " due ", " total ", " amount ", " from ", " date ", " reference ", " account ",
      " amendment ", " contract ", " delivered ", " shipment ", " proof ", " received ",
      " update ", " condition ", " within ", " days ", " completed ", " emergency ",
    ],
    de: [" der ", " die ", " und ", " rechnung ", " bitte ", " frist ", " betrag ", " sehr ", " geehrte ", " zahlung "],
    fr: [" le ", " la ", " les ", " facture ", " merci ", " monsieur ", " madame ", " délai ", " montant ", " veuillez "],
    es: [" el ", " la ", " los ", " factura ", " gracias ", " estimado ", " plazo ", " importe ", " solicitud ", " pago "],
  };
  for (const [lang, tokens] of Object.entries(dict)) {
    for (const tok of tokens) {
      if (lower.includes(tok)) scores[lang] += 1;
    }
  }
  if (/[äöüß]/.test(lower)) scores.de += 2;
  if (/[éèêàç]/.test(lower)) scores.fr += 1.5;
  if (/[ñáíóú¿¡]/.test(lower)) scores.es += 1.5;

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return sorted[0][1] > 0 ? sorted[0][0] : "unknown";
}

export function classifyDocument(text: string): {
  documentType: string;
  intent: string;
  urgency: Priority;
} {
  const lower = text.toLowerCase();

  let documentType = "correspondence";
  let intent = "general_correspondence";
  let urgency: Priority = "normal";

  if (/\b(legal notice|cease and desist|subpoena|attorney|counsel|statutory|lawsuit|demand letter|mahnung|mise en demeure|certificate of insurance|expired certificate|additional insured|formal notice)\b/.test(lower)) {
    documentType = "legal_notice";
    intent = "legal_notice";
    urgency = "critical";
  } else if (/\b(department of|internal revenue|epa|municipality|municipal|compliance notice|citation|code violation|fire marshal|tax notice|gov)\b/.test(lower)) {
    documentType = "government_notice";
    intent = "government_notice";
    urgency = "critical";
  } else if (/\b(contract amendment|amendment|addendum|contract modification|effective date|renewal|lease extension)\b/.test(lower)) {
    documentType = "contract_amendment";
    intent = "contract_amendment";
    urgency = "high";
  } else if (/\b(claim|damage|policy number|incident date|insured|adjuster|loss)\b/.test(lower)) {
    documentType = "claim";
    intent = "insurance_claim";
    urgency = "high";
  } else if (/\b(invoice|rechnung|facture|factura|payment request|amount due|total due|net 30|wire payment)\b/.test(lower)) {
    documentType = "invoice";
    intent = "payment_request";
  } else if (/\b(complaint|unacceptable|dispute|damaged|refund|reclamation|queja|escalat|dissatisfied)\b/.test(lower)) {
    documentType = "complaint";
    intent = "customer_complaint";
    urgency = "high";
  } else if (/\b(proof of delivery|pod|bill of lading|bol|delivered|consignee|shipment|received in good)\b/.test(lower)) {
    documentType = "proof_of_delivery";
    intent = "proof_of_delivery";
  } else if (/\b(address change|correction|update my account|name change|account correction|amend record)\b/.test(lower)) {
    documentType = "account_correction";
    intent = "account_correction";
  } else if (/\b(application|applicant|request for|enrollment|position|handwritten)\b/.test(lower)) {
    documentType = "application";
    intent = "application";
  }

  if (/\b(urgent|immediate|final notice|overdue|past due|24 hours|48 hours|frist|sofort|urgente)\b/.test(lower)) {
    if (urgency === "normal") urgency = "high";
    else if (urgency === "high" && /\b(final notice|legal|citation|24 hours)\b/.test(lower)) urgency = "critical";
  }

  return { documentType, intent, urgency };
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return s;

  const dot = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dot) {
    return `${dot[3]}-${dot[2].padStart(2, "0")}-${dot[1].padStart(2, "0")}`;
  }
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    return `${slash[3]}-${slash[1].padStart(2, "0")}-${slash[2].padStart(2, "0")}`;
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

const DATE_PATTERN =
  "(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\s+\\d{1,2},?\\s+\\d{4})";

function normalizeAmount(raw: string): string | null {
  const m = raw.match(/(USD|EUR|GBP|CAD|\$|€|£)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (!m) return null;
  const sym = (m[1] || "USD").toUpperCase();
  const curr =
    sym === "$" ? "USD" : sym === "€" ? "EUR" : sym === "£" ? "GBP" : sym;
  const num = Number(m[2].replace(/,/g, ""));
  if (Number.isNaN(num)) return null;
  return `${curr} ${num.toFixed(2)}`;
}

export function extractFieldsFromPages(
  pages: Array<{ pageNumber: number; text: string; words: TsvWord[]; avgConfidence: number }>,
  mode: "tesseract_basic" | "carrow_hybrid"
): {
  fields: ExtractionFieldDraft[];
  contradictoryAmounts: boolean;
  missingItems: string[];
  suggestedSteps: string[];
  draftResponse: string;
  qualityWarnings: string[];
} {
  const fullText = pages.map((p) => p.text).join("\n\n");
  const { documentType, intent } = classifyDocument(fullText);
  const fields: ExtractionFieldDraft[] = [];
  const qualityWarnings: string[] = [];

  const avgPageConf =
    pages.length > 0
      ? pages.reduce((a, p) => a + p.avgConfidence, 0) / pages.length
      : 0;
  if (mode === "carrow_hybrid" && avgPageConf > 0 && avgPageConf < 0.65) {
    qualityWarnings.push(
      `Low OCR confidence (${Math.round(avgPageConf * 100)}%) — possible handwriting, blur, skew, or degraded scan. Human verification required.`
    );
  }
  if (mode === "carrow_hybrid" && /\b(STAMP|RECEIVED|HANDWRITTEN|ANNOTATED)\b/i.test(fullText)) {
    qualityWarnings.push(
      "Stamps or annotation markers detected — verify handwritten edits against the original scan."
    );
  }

  function pushField(
    key: string,
    label: string,
    rawValue: string | null,
    normalized: string | null,
    baseConf: number,
    explicitPage?: number
  ) {
    const clean = rawValue ? rawValue.replace(/\s+/g, " ").trim() : null;
    if (!clean) {
      fields.push({
        fieldKey: key,
        fieldLabel: label,
        fieldValue: null,
        normalizedValue: null,
        confidence: 0,
        pageNumber: 1,
        bbox: null,
        sourceSpan: null,
        extractionMethod: mode,
      });
      return;
    }

    if (mode === "tesseract_basic") {
      fields.push({
        fieldKey: key,
        fieldLabel: label,
        fieldValue: clean,
        normalizedValue: normalized ?? clean,
        confidence: Number(Math.min(0.85, baseConf).toFixed(3)),
        pageNumber: explicitPage ?? 1,
        bbox: null,
        sourceSpan: clean,
        extractionMethod: mode,
      });
      return;
    }

    // Carrow Hybrid: ground value to exact page + pixel bbox + word confidence
    let foundPage = explicitPage ?? 1;
    let foundBbox: BoundingBox | null = null;
    let wordConf = 0;
    for (const p of pages) {
      const hit = locateSpanBbox(clean, p.words);
      if (hit.bbox) {
        foundPage = p.pageNumber;
        foundBbox = hit.bbox;
        wordConf = hit.confidence;
        break;
      }
    }
    const calibrated = foundBbox
      ? Math.min(0.99, baseConf * 0.45 + wordConf * 0.55)
      : Math.min(0.68, baseConf * 0.72); // Honest cap if not visually grounded

    fields.push({
      fieldKey: key,
      fieldLabel: label,
      fieldValue: clean,
      normalizedValue: normalized ?? clean,
      confidence: Number(calibrated.toFixed(3)),
      pageNumber: foundPage,
      bbox: foundBbox,
      sourceSpan: clean,
      extractionMethod: mode,
    });
  }

  // 1. Sender Email
  const emailMatch = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  pushField("sender_email", "Sender Email", emailMatch?.[0] ?? null, emailMatch?.[0]?.toLowerCase() ?? null, 0.94);

  // 2. Sender Name (From:, Sender:, Sincerely block, or top letterhead line)
  let senderName: string | null = null;
  const fromMatch = fullText.match(/(?:^|\n)\s*(?:From|Sender|Von|De|Absender)\s*:\s*([^\n<,]{2,60})/i);
  if (fromMatch) {
    senderName = fromMatch[1].trim();
  } else {
    const signOff = fullText.match(/(?:Sincerely|Regards|Best regards|Cordialement|Mit freundlichen Grüßen|Atentamente)[,\s]*\n+([^\n]{2,50})/i);
    if (signOff) {
      senderName = signOff[1].trim();
    } else if (mode === "carrow_hybrid") {
      const firstLines = fullText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 3 && l.length <= 55 && !/^(page|date|invoice|claim|notice|subject|to:|re:|ref)/i.test(l));
      if (firstLines.length > 0 && !/\d{4}/.test(firstLines[0])) {
        senderName = firstLines[0];
      }
    }
  }
  pushField("sender_name", "Sender / Organization", senderName, senderName, senderName ? 0.84 : 0);

  // 3. Reference Number
  const refMatch = fullText.match(
    /(?:Ref(?:erence)?|Policy|Claim|Invoice|Account|Case|Rechnungs(?:-?Nr\.?)?|Réf|Referencia)\s*(?:#|No\.?|Number|ID|Nr\.?)?\s*[:#]?\s*([A-Z]{1,6}[-/]?[A-Z0-9]{2,}(?:[-/][A-Z0-9]{2,})*|\d{5,})/i
  );
  pushField(
    "reference_number",
    "Reference Number",
    refMatch?.[1] ?? null,
    refMatch?.[1]?.toUpperCase() ?? null,
    refMatch ? 0.91 : 0
  );

  // 4. Document Date
  const docDateLabel = fullText.match(
    new RegExp(`(?:Date|Dated|Datum|Fecha)\\s*[:\\-]?\\s*(${DATE_PATTERN})`, "i")
  );
  const anyDate = fullText.match(new RegExp(DATE_PATTERN, "i"));
  const rawDocDate = docDateLabel?.[1] ?? anyDate?.[0] ?? null;
  pushField(
    "document_date",
    "Document Date",
    rawDocDate,
    rawDocDate ? normalizeDate(rawDocDate) : null,
    docDateLabel ? 0.9 : 0.72
  );

  // 5. Deadline / Due Date
  const deadlineLabel = fullText.match(
    new RegExp(
      `(?:Due(?:\\s+Date)?|Deadline|Respond\\s+by|Payment\\s+Due|Frist|Zahlbar\\s+bis|Échéance|Plazo|Fecha\\s+límite)\\s*[:\\-]?\\s*(${DATE_PATTERN})`,
      "i"
    )
  );
  let rawDeadline: string | null = deadlineLabel?.[1] ?? null;
  let normDeadline: string | null = rawDeadline ? normalizeDate(rawDeadline) : null;

  if (!rawDeadline && mode === "carrow_hybrid") {
    const withinDays = fullText.match(/within\s+(\d{1,3})\s+(?:calendar\s+|business\s+)?days/i);
    if (withinDays && rawDocDate) {
      const base = normalizeDate(rawDocDate);
      if (base) {
        const dt = new Date(`${base}T00:00:00Z`);
        dt.setUTCDate(dt.getUTCDate() + Number(withinDays[1]));
        rawDeadline = withinDays[0];
        normDeadline = dt.toISOString().slice(0, 10);
      }
    }
  }
  pushField("deadline_date", "Deadline / Due Date", rawDeadline, normDeadline, deadlineLabel ? 0.9 : 0.68);

  // 6. Amount & Contradiction Check
  const labeledAmounts = Array.from(
    fullText.matchAll(
      /(?:Total\s+Due|Amount\s+Due|Claim\s+Amount|Total|Amount|Balance|Betrag|Summe|Montant|Importe)\s*[:\-]?\s*((?:USD|EUR|GBP|CAD|\$|€|£)\s*[\d,]+(?:\.\d{2})?|[\d,]+\.\d{2}\s*(?:USD|EUR|GBP|€|£)?)/gi
    )
  );
  const amountValues = Array.from(
    new Set(
      labeledAmounts
        .map((m) => normalizeAmount(m[1]))
        .filter((x): x is string => Boolean(x))
    )
  );
  const fallbackAmt = fullText.match(/(?:USD|EUR|GBP|\$|€|£)\s*[\d,]+(?:\.\d{2})?/i);
  const primaryAmtRaw = labeledAmounts[0]?.[1] ?? fallbackAmt?.[0] ?? null;
  const primaryAmtNorm = primaryAmtRaw ? normalizeAmount(primaryAmtRaw) : null;
  const contradictoryAmounts = mode === "carrow_hybrid" && amountValues.length > 1;
  if (contradictoryAmounts) {
    qualityWarnings.push(
      `Conflicting monetary amounts detected (${amountValues.join(" vs. ")}) — verify authoritative total before approval.`
    );
  }
  pushField(
    "amount",
    "Monetary Amount",
    primaryAmtRaw,
    primaryAmtNorm,
    contradictoryAmounts ? 0.55 : labeledAmounts.length > 0 ? 0.91 : 0.7
  );

  // 7. Signature / Stamp Cue
  const hasSig = /\b(signed|signature|unterschrift|firma|signé)\b/i.test(fullText);
  pushField(
    "document_type",
    "Document Type",
    documentType.replace(/_/g, " "),
    documentType,
    mode === "carrow_hybrid" ? 0.88 : 0.75
  );
  pushField("intent", "Detected Intent", intent.replace(/_/g, " "), intent, mode === "carrow_hybrid" ? 0.86 : 0.72);

  // 8. Missing-information checklist by document type
  const missingItems: string[] = [];
  const getVal = (k: string) => fields.find((f) => f.fieldKey === k)?.fieldValue ?? null;
  if (!getVal("reference_number")) {
    missingItems.push("Missing reference / policy / invoice number");
  }
  if (!getVal("sender_email") && !getVal("sender_name")) {
    missingItems.push("Sender contact details incomplete");
  }
  if (intent === "insurance_claim") {
    if (!getVal("amount")) missingItems.push("Claimed dollar amount not stated");
    if (!/\b(photo|photograph|receipt|estimate|invoice|evidence|attached)\b/i.test(fullText)) {
      missingItems.push("Supporting photos / repair estimate");
    }
    if (!hasSig) missingItems.push("Signed claimant authorization");
  } else if (intent === "payment_request") {
    if (!getVal("amount")) missingItems.push("Invoice total amount missing");
    if (!getVal("deadline_date")) missingItems.push("Payment due date missing");
  } else if (intent === "contract_amendment" || intent === "legal_notice") {
    if (!hasSig) missingItems.push("Authorized signature verification");
  }

  // 9. Suggested Next Steps & Draft Response
  const suggestedSteps: string[] = [];
  if (qualityWarnings.length > 0) {
    suggestedSteps.push("Review low-confidence or flagged fields directly on the scan.");
  }
  if (missingItems.length > 0) {
    suggestedSteps.push("Send a zero-login TaskLink requesting the missing items.");
  }
  suggestedSteps.push(
    `Confirm case routing (${intent.replace(/_/g, " ")}) and verify SLA deadline${normDeadline ? ` (${normDeadline})` : ""}.`
  );
  suggestedSteps.push("Route drafted acknowledgment to Human Approval Centre before sending.");

  const senderGreeting = senderName ? `Dear ${senderName},` : "Hello,";
  const refBit = getVal("reference_number")
    ? ` (Reference: ${getVal("reference_number")})`
    : "";
  const missingBlock =
    missingItems.length > 0
      ? `\n\nTo complete processing, please upload the following via your secure TaskLink:\n${missingItems
          .map((m) => `- ${m}`)
          .join("\n")}`
      : "";
  const draftResponse = `${senderGreeting}\n\nThank you for your correspondence${refBit}. We have logged your submission as an active case for review by our team${
    normDeadline ? ` with a target deadline of ${normDeadline}` : ""
  }.${missingBlock}\n\nBest regards,\nOperations Team`;

  return {
    fields,
    contradictoryAmounts,
    missingItems,
    suggestedSteps,
    draftResponse,
    qualityWarnings,
  };
}
