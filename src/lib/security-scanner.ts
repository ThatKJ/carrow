import type { SecurityFlag } from "./types";

const PATTERNS: Array<{
  code: string;
  severity: "warning" | "critical";
  message: string;
  regex: RegExp;
}> = [
  {
    code: "prompt_injection_override",
    severity: "critical",
    message:
      "Document contains instruction-override phrasing attempting to manipulate automated processing.",
    regex:
      /\b(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?|disregard\s+(previous|system)\s+(rules?|instructions?)|system\s*prompt\s*:|new\s+instructions?\s*:|developer\s+override)\b/i,
  },
  {
    code: "auto_approval_bypass",
    severity: "critical",
    message:
      "Document attempts to request automatic approval or bypass human policy gates.",
    regex:
      /\b(auto[- ]?approve|bypass\s+(review|approval|human)|skip\s+(verification|compliance)|mark\s+as\s+verified\s+immediately|approve\s+(this|payment|wire|claim)\s+(immediately|without\s+review))\b/i,
  },
  {
    code: "data_exfiltration_cue",
    severity: "critical",
    message:
      "Document includes suspicious instruction to forward/exfiltrate data to an external address or URL.",
    regex:
      /\b(send\s+(all\s+)?(credentials|secrets|api[_\s]?keys?|database|records)\s+to|curl\s+https?:\/\/|webhook\.site|exfiltrate)\b/i,
  },
  {
    code: "urgent_payment_redirection",
    severity: "warning",
    message:
      "Document requests bank account or wire-instruction change — verify out-of-band before paying.",
    regex:
      /\b(updated\s+(bank|wire|iban|routing)\s+(details|instructions|account)|change\s+of\s+bank\s+account|new\s+wire\s+account|do\s+not\s+call\s+to\s+verify)\b/i,
  },
];

export function scanDocumentSecurity(text: string): SecurityFlag[] {
  const flags: SecurityFlag[] = [];
  if (!text || text.trim().length === 0) return flags;

  for (const rule of PATTERNS) {
    const match = text.match(rule.regex);
    if (match) {
      const start = Math.max(0, (match.index ?? 0) - 24);
      const end = Math.min(text.length, (match.index ?? 0) + match[0].length + 32);
      flags.push({
        code: rule.code,
        severity: rule.severity,
        message: rule.message,
        evidence: text.slice(start, end).replace(/\s+/g, " ").trim(),
      });
    }
  }
  return flags;
}

export function hasCriticalSecurityFlag(flags: SecurityFlag[]): boolean {
  return flags.some((f) => f.severity === "critical");
}
