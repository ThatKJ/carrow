import React from "react";

const STYLES: Record<string, string> = {
  // document & case statuses
  verified: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  closed: "bg-stone-100 text-stone-700 border-stone-200",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  extracted: "bg-blue-50 text-blue-800 border-blue-200/80",
  open: "bg-blue-50 text-blue-800 border-blue-200/80",
  in_review: "bg-amber-50 text-amber-800 border-amber-200/80",
  needs_review: "bg-amber-50 text-amber-800 border-amber-200/80",
  pending: "bg-amber-50 text-amber-800 border-amber-200/80",
  awaiting_approval: "bg-amber-50 text-amber-800 border-amber-200/80",
  awaiting_external: "bg-violet-50 text-violet-800 border-violet-200/80",
  active: "bg-violet-50 text-violet-800 border-violet-200/80",
  submitted: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  quarantined: "bg-rose-50 text-rose-800 border-rose-200/80",
  rejected: "bg-rose-50 text-rose-800 border-rose-200/80",
  revoked: "bg-stone-100 text-stone-500 border-stone-200",
  expired: "bg-stone-100 text-stone-500 border-stone-200",
  failed: "bg-rose-50 text-rose-800 border-rose-200/80",
  processing: "bg-stone-100 text-stone-700 border-stone-200",
  // priorities
  critical: "bg-rose-50 text-rose-800 border-rose-200/80",
  high: "bg-amber-50 text-amber-800 border-amber-200/80",
  normal: "bg-stone-50 text-stone-700 border-stone-200",
  low: "bg-stone-50 text-stone-500 border-stone-200",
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
  const cls = STYLES[value] ?? "bg-stone-50 text-stone-700 border-stone-200";
  const text = label ?? humanizeLabel(value);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${cls}`}
    >
      {text}
    </span>
  );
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
