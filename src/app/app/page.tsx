"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  AlertTriangle,
  ShieldCheck,
  Link2,
  FileText,
  Clock,
} from "lucide-react";
import { StatusBadge, formatDateTime } from "@/components/status-badge";

interface DashboardData {
  kpis: {
    totalDocs: number;
    processingSuccessRate: number;
    reviewRate: number;
    automationRate: number;
    extractionErrorRate: number;
    avgConfidence: number;
    openCases: number;
    closedCases: number;
    overdueCases: number;
    pendingApprovals: number;
    activeTaskLinks: number;
    quarantinedDocs: number;
    duplicateDocs: number;
  };
  recentAudit: Array<{
    seq: number;
    action: string;
    actor_label: string;
    entity_type: string;
    entity_id: string;
    entry_hash: string;
    created_at: string;
  }>;
  chain: { valid: boolean; checkedCount: number };
}

interface CaseRow {
  id: string;
  case_number: string;
  title: string;
  status: string;
  priority: string;
  department: string;
  deadline_at: string | null;
  pending_approvals: number;
}

export default function CommandCentrePage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [urgentCases, setUrgentCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/analytics").then((r) => r.json()),
      fetch("/api/cases").then((r) => r.json()),
    ])
      .then(([a, c]) => {
        setData(a);
        const list = (c.cases ?? []) as CaseRow[];
        setUrgentCases(
          list
            .filter((x) => !["resolved", "closed"].includes(x.status))
            .slice(0, 6)
        );
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="py-20 text-center text-[13px] text-zinc-500">
        Loading command centre…
      </div>
    );
  }

  const k = data.kpis;
  const kpiCards = [
    {
      label: "Open cases",
      value: k.openCases,
      sub: `${k.closedCases} closed · ${k.overdueCases} overdue`,
      href: "/app/cases",
      accent: k.overdueCases > 0 ? "text-rose-700" : "text-zinc-950",
    },
    {
      label: "Pending approvals",
      value: k.pendingApprovals,
      sub: `${k.quarantinedDocs} quarantined doc(s)`,
      href: "/app/approvals",
      accent: k.quarantinedDocs > 0 ? "text-rose-700" : "text-zinc-950",
    },
    {
      label: "Active TaskLinks",
      value: k.activeTaskLinks,
      sub: "Awaiting external uploads",
      href: "/app/cases?status=awaiting_external",
      accent: "text-violet-700",
    },
    {
      label: "Documents processed",
      value: k.totalDocs,
      sub: `${k.processingSuccessRate}% success · ${k.duplicateDocs} dup`,
      href: "/app/inbox",
      accent: "text-zinc-950",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
            Command Centre
          </h1>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Live correspondence execution queue computed from workspace records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/app/audit"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12px] font-mono-data ${
              data.chain.valid
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {data.chain.valid
              ? `Ledger valid (${data.chain.checkedCount})`
              : "Chain integrity alert"}
          </Link>
          <Link
            href="/app/inbox"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[13px] font-medium hover:bg-zinc-800 transition-colors"
          >
            Upload documents
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {k.quarantinedDocs > 0 && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[13px] text-rose-800">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{k.quarantinedDocs}</strong> document(s) quarantined due to
              suspected prompt-injection or policy bypass text.
            </span>
          </div>
          <Link
            href="/app/approvals"
            className="text-[12.5px] font-medium text-rose-900 underline underline-offset-4 shrink-0"
          >
            Review quarantine
          </Link>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="p-4 rounded-lg border border-zinc-200 bg-white hover:border-zinc-300 transition-colors"
          >
            <div className="text-[12px] text-zinc-500 font-medium">{c.label}</div>
            <div className={`mt-1.5 text-[28px] font-semibold font-mono-data leading-none ${c.accent}`}>
              {c.value}
            </div>
            <div className="mt-2 text-[11.5px] text-zinc-500">{c.sub}</div>
          </Link>
        ))}
      </div>

      {/* Execution Health Strip */}
      <div className="grid grid-cols-3 gap-4 p-4 rounded-lg border border-zinc-200 bg-zinc-50/70">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">
            Avg Extraction Confidence
          </div>
          <div className="mt-1 text-[16px] font-semibold font-mono-data text-zinc-900">
            {k.avgConfidence}%
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">
            Human Review Rate
          </div>
          <div className="mt-1 text-[16px] font-semibold font-mono-data text-zinc-900">
            {k.reviewRate}%
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">
            Field Correction Rate
          </div>
          <div className="mt-1 text-[16px] font-semibold font-mono-data text-zinc-900">
            {k.extractionErrorRate}%
          </div>
        </div>
      </div>

      {/* Split Lower Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-lg border border-zinc-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900">
              <Clock className="w-4 h-4 text-zinc-500" />
              Active Case Queue
            </div>
            <Link
              href="/app/cases"
              className="text-[12px] text-zinc-600 hover:text-zinc-950"
            >
              View all →
            </Link>
          </div>
          {urgentCases.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-zinc-500">
              No active cases yet. Upload a document in the Inbox to create one.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {urgentCases.map((c) => (
                <Link
                  key={c.id}
                  href={`/app/cases/${c.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data text-[11.5px] text-zinc-500">
                        {c.case_number}
                      </span>
                      <StatusBadge value={c.priority} />
                    </div>
                    <div className="text-[13px] font-medium text-zinc-900 truncate mt-0.5">
                      {c.title}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className="text-[11.5px] text-zinc-500 hidden sm:inline">
                      {c.department}
                    </span>
                    <StatusBadge value={c.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-lg border border-zinc-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-900">
              <FileText className="w-4 h-4 text-zinc-500" />
              Recent Audit Ledger
            </div>
            <Link
              href="/app/audit"
              className="text-[12px] text-zinc-600 hover:text-zinc-950"
            >
              Inspect chain →
            </Link>
          </div>
          {data.recentAudit.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-zinc-500">
              No audit events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {data.recentAudit.map((e) => (
                <div key={e.seq} className="px-4 py-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data font-medium text-zinc-900">
                      {e.action}
                    </span>
                    <span className="text-[11px] text-zinc-400 font-mono-data">
                      #{e.seq}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5 text-[11.5px] text-zinc-500">
                    <span className="truncate">{e.actor_label}</span>
                    <span className="shrink-0">{formatDateTime(e.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid sm:grid-cols-3 gap-3 text-[12.5px]">
        <Link
          href="/app/inbox"
          className="p-3 rounded-lg border border-zinc-200 hover:bg-zinc-50 flex items-center gap-2.5 text-zinc-700"
        >
          <FileText className="w-4 h-4 text-zinc-500" />
          Batch upload PDFs, scans & images
        </Link>
        <Link
          href="/app/cases"
          className="p-3 rounded-lg border border-zinc-200 hover:bg-zinc-50 flex items-center gap-2.5 text-zinc-700"
        >
          <Link2 className="w-4 h-4 text-violet-600" />
          Issue a zero-login external TaskLink
        </Link>
        <Link
          href="/app/settings"
          className="p-3 rounded-lg border border-zinc-200 hover:bg-zinc-50 flex items-center gap-2.5 text-zinc-700"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Configure routing rules & API keys
        </Link>
      </div>
    </div>
  );
}
