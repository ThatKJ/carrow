import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info } from "lucide-react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-[620px]">
        <h1 className="page-title">{title}</h1>
        {description && (
          <p className="mt-1.5 text-[14px] leading-[1.55] text-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink transition-colors"
    >
      <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
      {label}
    </Link>
  );
}

export function Panel({
  title,
  count,
  action,
  children,
  className = "",
  flush = false,
}: {
  title?: React.ReactNode;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Rows run edge to edge (lists and tables). */
  flush?: boolean;
}) {
  return (
    <section className={`panel overflow-hidden ${className}`}>
      {title && (
        <div
          className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 ${
            flush ? "py-3.5 border-b border-line" : "pt-4"
          }`}
        >
          <h2 className="panel-title">
            {title}
            {count !== undefined && (
              <span className="ml-2 font-mono-data text-[12px] font-normal text-muted">
                {count}
              </span>
            )}
          </h2>
          {action}
        </div>
      )}
      {flush ? children : <div className="px-5 pt-3 pb-5">{children}</div>}
    </section>
  );
}

/** Small bar + number so confidence reads at a glance without relying on colour. */
export function Confidence({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const low = value < 0.72;
  return (
    <span
      className="inline-flex items-center gap-2 font-mono-data text-[12px]"
      title={low ? "Below the default review threshold" : "Extraction confidence"}
    >
      <span className="w-8 h-[3px] rounded-full bg-line overflow-hidden" aria-hidden="true">
        <span
          className={`block h-full rounded-full ${low ? "bg-amber-600" : "bg-ink"}`}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className={low ? "text-amber-800" : "text-ink-soft"}>{pct}%</span>
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full overflow-x-auto p-[3px] rounded-full bg-[#f1f3f6]"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`h-[30px] px-3.5 rounded-full text-[12.5px] font-medium whitespace-nowrap transition-colors ${
            o.value === value
              ? "bg-white text-ink shadow-[0_1px_3px_rgba(3,7,18,0.12)]"
              : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading content">
      <div>
        <div className="h-7 w-44 rounded-lg bg-line/80" />
        <div className="mt-3 h-4 w-full max-w-[340px] rounded bg-line/50" />
      </div>
      <div className="panel divide-y divide-line">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="space-y-2.5 flex-1">
              <div className="h-3.5 w-1/3 rounded bg-line/80" />
              <div className="h-3 w-1/2 rounded bg-line/50" />
            </div>
            <div className="h-5 w-20 rounded-full bg-line/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-14 px-6 text-center rounded-[var(--radius-panel)] border border-dashed border-line-strong bg-surface">
      <div className="text-[15px] font-semibold tracking-[-0.015em] text-ink">{title}</div>
      <p className="text-[13.5px] leading-[1.55] text-muted mt-1.5 max-w-[380px] mx-auto">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const TONES = {
  success: { cls: "border-emerald-200 bg-emerald-50/60", icon: "text-emerald-700", Icon: CheckCircle2 },
  error: { cls: "border-rose-200 bg-rose-50/60", icon: "text-rose-700", Icon: AlertTriangle },
  warning: { cls: "border-amber-200 bg-amber-50/60", icon: "text-amber-700", Icon: AlertTriangle },
  info: { cls: "border-steel/50 bg-steel-soft/60", icon: "text-steel-ink", Icon: Info },
} as const;

export function AlertBanner({
  tone,
  children,
  action,
}: {
  tone: keyof typeof TONES;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const t = TONES[tone];
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`px-4 py-3 rounded-xl border text-[13px] leading-[1.55] text-ink flex flex-wrap items-center justify-between gap-x-4 gap-y-2 animate-subtle ${t.cls}`}
    >
      <div className="min-w-0 flex-1 basis-[220px] flex items-start gap-2.5">
        <t.Icon className={`w-4 h-4 mt-0.5 shrink-0 ${t.icon}`} aria-hidden="true" />
        <div className="min-w-0 break-words">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
