"use client";

import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { humanizeLabel, formatDurationHours } from "@/components/status-badge";
import { PageSkeleton } from "@/components/ui";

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

function BarCard({
  title,
  rows,
  barColor = "bg-stone-900",
}: {
  title: string;
  rows: Bucket[];
  barColor?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => Number(r.count)));
  return (
    <div className="p-4 rounded-xl border border-stone-200 bg-white">
      <div className="text-[13px] font-semibold text-stone-900 mb-3">{title}</div>
      {rows.length === 0 ? (
        <div className="text-[12.5px] text-stone-500">No data recorded yet.</div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="text-stone-700">{humanizeLabel(r.label)}</span>
                <span className="font-mono-data text-stone-900 font-medium">
                  {r.count}
                </span>
              </div>
              <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${(Number(r.count) / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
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
    ["On-time SLA rate", `${k.slaComplianceRate ?? 100}%`],
    ["Cases closed with proof", String(k.closedCases)],
    ["Avg resolution time", formatDurationHours(k.avgCompletionHours)],
    ["External uploads received", String(k.completedTaskLinks ?? 0)],
    ["Conflicts caught", String(k.contradictionsDetected ?? 0)],
    ["Extraction confidence", `${k.avgConfidence}%`],
    ["Fields edited by staff", `${k.extractionErrorRate}%`],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-stone-950">
            ROI &amp; Analytics
          </h1>
          <p className="text-[13px] text-stone-500 mt-0.5">
            Live operational performance and estimated time saved across your portfolio.
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-[12.5px] font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print ROI Report
        </button>
      </div>

      {/* Measured Business Actuals (clean 4x2 grid) */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          Measured Performance
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {businessMetrics.map(([label, value]) => (
            <div key={label} className="p-4 rounded-xl border border-stone-200 bg-white">
              <div className="text-[12px] text-stone-500">{label}</div>
              <div className="mt-1.5 text-[22px] font-semibold font-mono-data text-stone-950">
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Estimated Time & Cost Savings */}
      <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
              Estimated Operating Savings
            </div>
            <p className="text-[12px] text-emerald-900/80 mt-0.5">
              Modeled at 12 min saved per document processed and 20 min (3 follow-ups) per completed TaskLink.
            </p>
          </div>
          <label className="text-[12px] text-emerald-900 flex items-center gap-2">
            Staff hourly rate ($)
            <input
              type="number"
              min={15}
              max={250}
              value={hourlyRate}
              onChange={(e) => setHourlyRate(Math.max(15, Number(e.target.value) || 45))}
              className="w-20 px-2 py-1 rounded-md border border-emerald-300 bg-white font-mono-data text-stone-900"
            />
          </label>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-lg border border-emerald-200 bg-white">
            <div className="text-[11.5px] text-stone-500">Est. staff hours saved</div>
            <div className="mt-1 text-[22px] font-semibold font-mono-data text-stone-950">
              {estHours} hrs
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-emerald-200 bg-white">
            <div className="text-[11.5px] text-stone-500">Est. follow-up emails avoided</div>
            <div className="mt-1 text-[22px] font-semibold font-mono-data text-stone-950">
              {k.estimatedFollowUpsAvoided ?? 0}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-emerald-200 bg-white">
            <div className="text-[11.5px] text-stone-500">Est. operating cost saved</div>
            <div className="mt-1 text-[22px] font-semibold font-mono-data text-emerald-800">
              ${estSavingsUsd.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Operational Breakdowns */}
      <div className="grid md:grid-cols-2 gap-4">
        <BarCard
          title="Open Queue by Department"
          rows={data.breakdowns.byDepartmentBottlenecks ?? []}
          barColor="bg-amber-600"
        />
        <BarCard
          title="Documents by Category"
          rows={data.breakdowns.byIntent}
          barColor="bg-blue-600"
        />
        <BarCard
          title="Cases by Status"
          rows={data.breakdowns.byCaseStatus}
          barColor="bg-emerald-600"
        />
        <BarCard
          title="Documents by Intake Source"
          rows={data.breakdowns.byChannel}
          barColor="bg-violet-600"
        />
      </div>

      {/* Collapsible System Telemetry (kept out of primary executive view) */}
      <details className="rounded-xl border border-stone-200 bg-white p-4 text-[12.5px]">
        <summary className="font-medium text-stone-700 cursor-pointer">
          System processing telemetry (advanced)
        </summary>
        <div className="mt-3 grid sm:grid-cols-3 gap-3 text-[12px] text-stone-600 font-mono-data">
          <div>Processing success: {k.processingSuccessRate}%</div>
          <div>Avg OCR latency: {k.avgLatencyMs}ms / doc</div>
          <div>Est. local compute: ${k.estimatedCostUsd.toFixed(4)}</div>
        </div>
      </details>
    </div>
  );
}
