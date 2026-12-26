"use client";

import React, { useEffect, useState } from "react";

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
    avgCompletionHours: number | null;
  };
  breakdowns: {
    byIntent: Bucket[];
    byLanguage: Bucket[];
    byChannel: Bucket[];
    byCaseStatus: Bucket[];
  };
}

function BarCard({ title, rows }: { title: string; rows: Bucket[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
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
                  style={{ width: `${(r.count / max) * 100}%` }}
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

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) {
    return <div className="py-20 text-center text-[13px] text-zinc-500">Computing live analytics…</div>;
  }

  const k = data.kpis;
  const stats = [
    ["Incoming Documents", String(k.totalDocs)],
    ["Processing Success", `${k.processingSuccessRate}%`],
    ["Human Review Rate", `${k.reviewRate}%`],
    ["Automation Rate", `${k.automationRate}%`],
    ["Extraction Error (Human Edited)", `${k.extractionErrorRate}%`],
    ["Avg Confidence", `${k.avgConfidence}%`],
    ["Avg Completion Time", k.avgCompletionHours !== null ? `${k.avgCompletionHours}h` : "No closed yet"],
    ["Avg Latency / Doc", `${k.avgLatencyMs}ms`],
    ["Overdue Open Cases", String(k.overdueCases)],
    ["Est. Local Compute Cost", `$${k.estimatedCostUsd.toFixed(4)}`],
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
          Analytics
        </h1>
        <p className="text-[13px] text-zinc-500 mt-0.5">
          Real SQL metrics calculated live from your organisation&apos;s documents, field corrections, and cases. Zero synthetic chart placeholders.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {stats.map(([label, value]) => (
          <div key={label} className="p-3.5 rounded-lg border border-zinc-200 bg-white">
            <div className="text-[11px] text-zinc-500">{label}</div>
            <div className="mt-1 text-[20px] font-semibold font-mono-data text-zinc-950">
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <BarCard title="Documents by Detected Intent" rows={data.breakdowns.byIntent} />
        <BarCard title="Cases by Lifecycle Status" rows={data.breakdowns.byCaseStatus} />
        <BarCard title="Documents by Intake Channel" rows={data.breakdowns.byChannel} />
        <BarCard title="Documents by Detected Language" rows={data.breakdowns.byLanguage} />
      </div>
    </div>
  );
}
