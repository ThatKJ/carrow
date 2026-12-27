"use client";

import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { humanizeLabel, formatDurationHours } from "@/components/status-badge";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui";

interface Bucket {
  label: string;
  count: number;
}

interface AnalyticsPayload {
  kpis: {
    totalDocs: number;
    processingSuccessRate: number;
    reviewRate: number;
    automationRate: number;
    extractionErrorRate: number;
    avgConfidence: number;
    avgLatencyMs: number;
    estimatedCostUsd: number;
    openCases: number;
    closedCases: number;
    overdueCases: number;
    pendingApprovals: number;
    activeTaskLinks: number;
    completedTaskLinks?: number;
    slaComplianceRate?: number;
    contradictionsDetected?: number;
    estimatedFollowUpsAvoided?: number;
    estimatedHoursSaved?: number;
    avgCompletionHours: number | null;
  };
  breakdowns: {
    byIntent: Bucket[];
    byLanguage: Bucket[];
    byChannel: Bucket[];
    byCaseStatus: Bucket[];
    byDepartmentBottlenecks?: Bucket[];
  };
}

/** One hue: length carries the comparison, the label carries the meaning. */
function BarPanel({ title, rows }: { title: string; rows: Bucket[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.count)));
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">No data recorded yet.</p>
      ) : (
        <ul className="space-y-3 pt-1">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between gap-4 text-[13px] mb-1.5">
                <span className="min-w-0 truncate">{humanizeLabel(r.label)}</span>
                <span className="font-medium tabular-nums">{r.count}</span>
              </div>
              <div className="h-[6px] rounded-full bg-steel-soft overflow-hidden" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-steel animate-grow origin-left"
                  style={{ width: `${(Number(r.count) / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [hourlyRate, setHourlyRate] = useState(45);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) {
    return <PageSkeleton rows={4} />;
  }

  const k = data.kpis;
  const estHours = k.estimatedHoursSaved ?? 0;
  const estSavingsUsd = Math.round(estHours * hourlyRate);

  const businessMetrics = [
    ["Documents received", String(k.totalDocs)],
    ["On-time SLA rate", k.slaComplianceRate === undefined ? "—" : `${k.slaComplianceRate}%`],
    ["Cases closed with proof", String(k.closedCases)],
    ["Avg resolution time", formatDurationHours(k.avgCompletionHours)],
    ["External uploads received", String(k.completedTaskLinks ?? 0)],
    ["Conflicts caught", String(k.contradictionsDetected ?? 0)],
    ["Extraction confidence", `${k.avgConfidence}%`],
    ["Fields edited by staff", `${k.extractionErrorRate}%`],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Operational performance across your portfolio, and the time it may be saving."
        actions={
          <button onClick={() => window.print()} className="btn btn-secondary">
            <Printer className="w-3.5 h-3.5" /> Print report
          </button>
        }
      />

      <Panel flush title="Measured performance">
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line">
          {businessMetrics.map(([label, value]) => (
            <div key={label} className="bg-white px-5 py-4.5 flex flex-col">
              <dt className="text-[13px] leading-[1.4] text-muted">{label}</dt>
              <dd className="mt-auto pt-2 text-[26px] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>

      {/* Dashed like every other suggestion in the product: modeled, not measured */}
      <section className="rounded-[var(--radius-panel)] border border-dashed border-steel bg-steel-soft/45 p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1 basis-[280px] max-w-[560px]">
            <h2 className="panel-title">Estimated savings</h2>
            <p className="mt-1 text-[13px] leading-[1.55] text-steel-ink">
              A model, not a measurement: 12 minutes per document processed and 20 minutes (3
              follow-ups) per completed TaskLink.
            </p>
          </div>
          <label className="text-[13px] text-ink-soft flex items-center gap-2.5">
            Staff hourly rate ($)
            <input
              type="number"
              min={15}
              max={250}
              value={hourlyRate}
              onChange={(e) => setHourlyRate(Math.max(15, Number(e.target.value) || 45))}
              className="field w-[84px] tabular-nums"
            />
          </label>
        </div>
        <dl className="mt-5 grid sm:grid-cols-3 gap-x-8 gap-y-4">
          {[
            ["Staff hours saved", `${estHours} hrs`],
            ["Follow-up emails avoided", String(k.estimatedFollowUpsAvoided ?? 0)],
            ["Operating cost saved", `$${estSavingsUsd.toLocaleString()}`],
          ].map(([label, value]) => (
            <div key={label} className="pt-3 border-t border-steel/50">
              <dt className="text-[13px] text-muted">{label} (est.)</dt>
              <dd className="mt-1.5 text-[26px] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        <BarPanel title="Open queue by department" rows={data.breakdowns.byDepartmentBottlenecks ?? []} />
        <BarPanel title="Documents by category" rows={data.breakdowns.byIntent} />
        <BarPanel title="Cases by status" rows={data.breakdowns.byCaseStatus} />
        <BarPanel title="Documents by intake source" rows={data.breakdowns.byChannel} />
      </div>

      <details className="panel px-5 py-4 text-[13px]">
        <summary className="font-medium cursor-pointer rounded">System processing telemetry</summary>
        <dl className="mt-4 grid sm:grid-cols-3 gap-4">
          {[
            ["Processing success", `${k.processingSuccessRate}%`],
            ["Average OCR latency per document", `${k.avgLatencyMs} ms`],
            ["Estimated local compute", `$${k.estimatedCostUsd.toFixed(4)}`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
