import React from "react";

export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading content">
      <div className="h-7 w-52 rounded-md bg-stone-200/80" />
      <div className="h-4 w-80 rounded bg-stone-200/60" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-lg border border-stone-200 bg-white p-4">
            <div className="h-3 w-20 rounded bg-stone-200/70" />
            <div className="h-7 w-12 rounded bg-stone-200/90 mt-3" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-stone-200 bg-white divide-y divide-stone-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="h-3.5 w-1/3 rounded bg-stone-200/80" />
              <div className="h-3 w-1/2 rounded bg-stone-200/50" />
            </div>
            <div className="h-6 w-20 rounded-md bg-stone-200/70" />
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
    <div className="py-12 px-6 text-center rounded-lg border border-dashed border-stone-300 bg-stone-50/50">
      <div className="text-[14px] font-semibold text-stone-900">{title}</div>
      <p className="text-[12.5px] text-stone-500 mt-1 max-w-[380px] mx-auto">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AlertBanner({
  tone,
  children,
  action,
}: {
  tone: "success" | "error" | "warning" | "info";
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const cls =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50/90 text-emerald-900"
      : tone === "error"
        ? "border-rose-200 bg-rose-50/90 text-rose-900"
        : tone === "warning"
          ? "border-amber-200 bg-amber-50/90 text-amber-950"
          : "border-blue-200 bg-blue-50/80 text-blue-950";
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`px-3.5 py-2.5 rounded-lg border text-[12.5px] flex flex-wrap items-center justify-between gap-3 ${cls}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
