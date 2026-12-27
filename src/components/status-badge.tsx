import React from "react";

type Tone = "neutral" | "quiet" | "sky" | "attention" | "risk" | "good";

/**
 * Colour is reserved for states that change what someone should do next.
 * Every badge keeps a text label, so colour is never the only signal.
 */
const TONES: Record<string, Tone> = {
  verified: "good",
  approved: "good",
  resolved: "good",
  submitted: "good",
  closed: "good",
  extracted: "neutral",
  open: "neutral",
  processing: "quiet",
  in_review: "attention",
  needs_review: "attention",
  pending: "attention",
  awaiting_approval: "attention",
  awaiting_external: "sky",
  active: "sky",
  quarantined: "risk",
  rejected: "risk",
  failed: "risk",
  revoked: "quiet",
  expired: "quiet",
  critical: "risk",
  high: "attention",
  normal: "neutral",
  low: "quiet",
};

const TONE_STYLES: Record<Tone, { cls: string; dot: string }> = {
  neutral: { cls: "border-line text-ink-soft bg-white", dot: "bg-ink" },
  quiet: { cls: "border-line text-muted bg-white", dot: "bg-line-strong" },
  sky: { cls: "border-steel/50 text-ink-soft bg-steel-soft/70", dot: "bg-steel" },
  attention: { cls: "border-amber-200 text-amber-900 bg-amber-50/70", dot: "bg-amber-500" },
  risk: { cls: "border-rose-200 text-rose-800 bg-rose-50/70", dot: "bg-rose-600" },
  good: { cls: "border-emerald-200 text-emerald-900 bg-emerald-50/60", dot: "bg-emerald-600" },
};

const HUMAN_LABELS: Record<string, string> = {
  needs_review: "Needs review",
  in_review: "In review",
  awaiting_approval: "Needs approval",
  awaiting_external: "Waiting on sender",
  quarantined: "Quarantined",
  extracted: "Ready",
  verified: "Verified",
  payment_request: "Invoice / Payment",
  legal_notice: "Notice / COI",
  government_notice: "Municipal / Gov",
  contract_amendment: "Lease / Contract",
  customer_complaint: "Complaint",
  insurance_claim: "Insurance Claim",
  account_correction: "Account Update",
  proof_of_delivery: "Proof of Delivery",
  general_correspondence: "Correspondence",
  api: "API",
  email: "Email",
  upload: "Upload",
  batch: "Batch",
  tasklink: "TaskLink",
};

export function humanizeLabel(raw: string | null | undefined): string {
  if (!raw) return "—";
  const key = raw.toLowerCase();
  if (HUMAN_LABELS[key]) return HUMAN_LABELS[key];
  return raw
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Formats extracted currency/values cleanly for humans (e.g. "USD 2000000.00" -> "$2,000,000.00")
 * and humanizes raw snake_case intents.
 */
export function formatDisplayValue(raw: string | null | undefined): string {
  if (!raw) return "—";
  const m = raw.match(/^(USD|EUR|GBP|INR)\s+([0-9]+(?:\.[0-9]+)?)$/i);
  if (m) {
    const num = Number(m[2]);
    if (Number.isFinite(num)) {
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
  }
  if (/^[a-z]+_[a-z_]+$/.test(raw) || HUMAN_LABELS[raw.toLowerCase()]) {
    return humanizeLabel(raw);
  }
  if (raw === "invoice" || raw === "claim" || raw === "complaint" || raw === "correspondence") {
    return humanizeLabel(raw);
  }
  return raw;
}

export function formatDurationHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return "—";
  if (hours < 0.05) return "< 3 min";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  return `${hours.toFixed(1)}h`;
}

export function StatusBadge({
  value,
  label,
}: {
  value: string;
  label?: string;
}) {
  const tone = TONE_STYLES[TONES[value] ?? "neutral"];
  const text = label ?? humanizeLabel(value);
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full border text-[11.5px] font-medium whitespace-nowrap ${tone.cls}`}
    >
      <span className={`w-[5px] h-[5px] rounded-full shrink-0 ${tone.dot}`} aria-hidden="true" />
      {text}
    </span>
  );
}

/** Priority as plain weighted text: only high and critical earn emphasis. */
export function PriorityLabel({ value }: { value: string }) {
  const cls =
    value === "critical"
      ? "text-rose-700 font-medium"
      : value === "high"
        ? "text-amber-800 font-medium"
        : "text-muted";
  return <span className={`text-[12.5px] ${cls}`}>{humanizeLabel(value)}</span>;
}

/** "Due Jan 15" / "3d overdue" relative to now. */
export function dueLabel(
  iso: string | null | undefined,
  status?: string
): { text: string; overdue: boolean } {
  if (!iso) return { text: "No deadline", overdue: false };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { text: iso, overdue: false };
  const done = status === "closed" || status === "resolved";
  const diff = d.getTime() - Date.now();
  if (!done && diff < 0) {
    const days = Math.floor(-diff / 86_400_000);
    return { text: days < 1 ? "Overdue today" : `${days}d overdue`, overdue: true };
  }
  return {
    text: `${done ? "" : "Due "}${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
    overdue: false,
  };
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
