import React from "react";

const STYLES: Record<string, string> = {
  // document & case statuses
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  closed: "bg-zinc-100 text-zinc-700 border-zinc-200",
  resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  extracted: "bg-blue-50 text-blue-700 border-blue-200",
  open: "bg-blue-50 text-blue-700 border-blue-200",
  in_review: "bg-amber-50 text-amber-800 border-amber-200",
  needs_review: "bg-amber-50 text-amber-800 border-amber-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_approval: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_external: "bg-violet-50 text-violet-700 border-violet-200",
  active: "bg-violet-50 text-violet-700 border-violet-200",
  submitted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  quarantined: "bg-rose-50 text-rose-700 border-rose-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
  revoked: "bg-zinc-100 text-zinc-500 border-zinc-200",
  expired: "bg-zinc-100 text-zinc-500 border-zinc-200",
  failed: "bg-rose-50 text-rose-700 border-rose-200",
  processing: "bg-zinc-100 text-zinc-700 border-zinc-200",
  // priorities
  critical: "bg-rose-50 text-rose-700 border-rose-200",
  high: "bg-amber-50 text-amber-800 border-amber-200",
  normal: "bg-zinc-50 text-zinc-700 border-zinc-200",
  low: "bg-zinc-50 text-zinc-500 border-zinc-200",
};

export function StatusBadge({
  value,
  label,
}: {
  value: string;
  label?: string;
}) {
  const cls =
    STYLES[value] ?? "bg-zinc-50 text-zinc-700 border-zinc-200";
  const text = label ?? value.replace(/_/g, " ");
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium capitalize whitespace-nowrap ${cls}`}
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
