"use client";

import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";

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

function BarCard({ title, rows }: { title: string; rows: Bucket[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.count)));
  return (
    <div className="p-4 rounded-lg border border-zinc-200 bg-white">
      <div className="text-[13px] font-semibold text-zinc-900 mb-3">{title}</div>
      {rows.length === 0 ? (
        <div className="text-[12.5px] text-zinc-500">No data recorded yet.</div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="capitalize text-zinc-700">
                  {r.label.replace(/_/g, " ")}
                </span>
                <span className="font-mono-data text-zinc-900 font-medium">
                  {r.count}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className="h-full bg-zinc-900 rounded-full"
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
    return <div className="py-20 text-center text-[13px] text-zinc-500">Computing live analytics…</div>;
  }

  const k = data.kpis;
  const estHours = k.estimatedHoursSaved ?? 0;
  const estSavingsUsd = Math.round(estHours * hourlyRate);

  const measuredStats = [
    ["Incoming Documents", String(k.totalDocs)],
    ["Processing Success", `${k.processingSuccessRate}%`],
    ["SLA Compliance", `${k.slaComplianceRate ?? 100}%`],
    ["Closed Cases (Verified)", String(k.closedCases)],
    ["TaskLinks Completed", String(k.completedTaskLinks ?? 0)],
    ["Contradictions Caught", String(k.contradictionsDetected ?? 0)],
    ["Extraction Error (Edited)", `${k.extractionErrorRate}%`],
    ["Avg Confidence", `${k.avgConfidence}%`],
    ["Avg Resolution Time", k.avgCompletionHours !== null ? `${k.avgCompletionHours}h` : "—"],
    ["Avg Latency / Doc", `${k.avgLatencyMs}ms`],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
            Analytics & Customer ROI
          </h1>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Live SQL operational metrics separated explicitly from configurable ROI estimates.
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print / Export ROI Report
        </button>
      </div>

      {/* Measured Actuals */}
      <div className="space-y-2">
        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Measured Operational Actuals (SQL Ground Truth)
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {measuredStats.map(([label, value]) => (
            <div key={label} className="p-3.5 rounded-lg border border-zinc-200 bg-white">
              <div className="text-[11px] text-zinc-500">{label}</div>
              <div className="mt-1 text-[20px] font-semibold font-mono-data text-zinc-950">
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Transparent ROI Estimate Panel */}
      <div className="p-5 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-emerald-800">
              Estimated Operating Impact (Transparent Assumptions — Not Guaranteed)
            </div>
            <p className="text-[12px] text-emerald-900/80 mt-0.5">
              Assumes 12 min saved per processed correspondence item + 20 min saved per zero-login TaskLink collection.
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
              className="w-20 px-2 py-1 rounded border border-emerald-300 bg-white font-mono-data text-zinc-900"
            />
          </label>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-md border border-emerald-200 bg-white">
            <div className="text-[11px] text-zinc-500">Est. Staff Hours Saved</div>
            <div className="mt-1 text-[22px] font-semibold font-mono-data text-zinc-950">
              {estHours} hrs
            </div>
          </div>
          <div className="p-3.5 rounded-md border border-emerald-200 bg-white">
            <div className="text-[11px] text-zinc-500">Est. Manual Follow-Ups Avoided</div>
            <div className="mt-1 text-[22px] font-semibold font-mono-data text-zinc-950">
              {k.estimatedFollowUpsAvoided ?? 0}
            </div>
          </div>
          <div className="p-3.5 rounded-md border border-emerald-200 bg-white">
            <div className="text-[11px] text-zinc-500">Est. Operating Cost Saved</div>
            <div className="mt-1 text-[22px] font-semibold font-mono-data text-emerald-800">
              ${estSavingsUsd.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Bottlenecks & Breakdowns */}
      <div className="grid md:grid-cols-2 gap-4">
        <BarCard
          title="Open Queue Bottlenecks by Department"
          rows={data.breakdowns.byDepartmentBottlenecks ?? []}
        />
        <BarCard title="Documents by Detected Intent" rows={data.breakdowns.byIntent} />
        <BarCard title="Cases by Lifecycle Status" rows={data.breakdowns.byCaseStatus} />
        <BarCard title="Documents by Intake Channel" rows={data.breakdowns.byChannel} />
      </div>
    </div>
  );
}
