"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  AlertTriangle,
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { StatusBadge, formatDateTime, humanizeLabel } from "@/components/status-badge";
import { PageSkeleton, EmptyState, AlertBanner } from "@/components/ui";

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

const AUDIT_LABELS: Record<string, string> = {
  "org.created": "Workspace created",
  "org.demo_seeded": "Demo workspace loaded",
  "org.workflow_pack_applied": "Workflow pack applied",
  "auth.login": "Team member signed in",
  "document.processed": "Document extracted",
  "document.quarantined": "Suspicious document quarantined",
  "document.verified": "Document verified",
  "case.created": "Case opened",
  "case.updated": "Case updated",
  "case.closed": "Case closed with proof",
  "approval.requested": "Approval requested",
  "approval.approved": "Approval granted",
  "approval.rejected": "Approval rejected",
  "tasklink.created": "External link sent",
  "tasklink.submitted": "External document received",
  "tasklink.revoked": "External link revoked",
};

export default function CommandCentrePage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [urgentCases, setUrgentCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hideGuide, setHideGuide] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/analytics").then((r) => r.json()),
      fetch("/api/cases").then((r) => r.json()),
    ])
      .then(([a, c]) => {
        setData(a);
        const list = (c.cases ?? []) as CaseRow[];
        setUrgentCases(
          list.filter((x) => !["resolved", "closed"].includes(x.status)).slice(0, 6)
        );
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <PageSkeleton rows={5} />;
  }

  const k = data.kpis;
  const kpiCards = [
    {
      label: "Open cases",
      value: k.openCases,
      sub: `${k.closedCases} closed · ${k.overdueCases} overdue`,
      href: "/app/cases",
      accent: k.overdueCases > 0 ? "text-rose-700" : "text-stone-950",
    },
    {
      label: "Needs approval",
      value: k.pendingApprovals,
      sub:
        k.quarantinedDocs > 0
          ? `${k.quarantinedDocs} quarantined`
          : "All clear for review",
      href: "/app/approvals",
      accent: k.quarantinedDocs > 0 ? "text-rose-700" : "text-stone-950",
    },
    {
      label: "Waiting on senders",
      value: k.activeTaskLinks,
      sub: "Active external upload links",
      href: "/app/cases?status=awaiting_external",
      accent: "text-violet-700",
    },
    {
      label: "Documents received",
      value: k.totalDocs,
      sub: `${k.processingSuccessRate}% extracted cleanly`,
      href: "/app/inbox",
      accent: "text-stone-950",
    },
  ];

  const onboardingSteps = [
    {
      label: "Upload first letter, COI, or notice",
      done: k.totalDocs > 0,
      href: "/app/inbox",
    },
    {
      label: "Send an external upload link",
      done: k.activeTaskLinks > 0 || k.closedCases > 0,
      href: "/app/cases",
    },
    {
      label: "Review a pending approval",
      done: k.closedCases > 0,
      href: "/app/approvals",
    },
    {
      label: "Close first case with proof",
      done: k.closedCases > 0,
      href: "/app/cases",
    },
  ];
  const doneSteps = onboardingSteps.filter((s) => s.done).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-stone-950">
            Overview
          </h1>
          <p className="text-[13px] text-stone-500 mt-0.5">
            Everything that arrived, what is waiting on people, and what needs your decision today.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/app/audit"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium ${
              data.chain.valid
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {data.chain.valid
              ? `Audit trail verified (${data.chain.checkedCount})`
              : "Audit verification needed"}
          </Link>
          <Link
            href="/app/inbox"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#141413] text-white text-[13px] font-medium hover:bg-stone-800 transition-colors"
          >
            Upload mail
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Quarantine Alert */}
      {k.quarantinedDocs > 0 && (
        <AlertBanner
          tone="error"
          action={
            <Link
              href="/app/approvals"
              className="text-[12.5px] font-semibold text-rose-900 underline underline-offset-4"
            >
              Review now →
            </Link>
          }
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{k.quarantinedDocs}</strong>{" "}
              {k.quarantinedDocs === 1 ? "document was" : "documents were"} held in
              security quarantine due to suspicious override instructions.
            </span>
          </span>
        </AlertBanner>
      )}

      {/* Guided Onboarding Progress (shows until all 4 milestones complete) */}
      {!hideGuide && doneSteps < onboardingSteps.length && (
        <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-semibold text-stone-950">
                Quick Start ({doneSteps} of {onboardingSteps.length} complete)
              </div>
              <div className="text-[12px] text-stone-500">
                Complete one full correspondence-to-closure cycle in under 3 minutes.
              </div>
            </div>
            <button
              onClick={() => setHideGuide(true)}
              className="text-[11.5px] text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {onboardingSteps.map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className={`p-2.5 rounded-lg border text-[12px] flex items-center gap-2 transition-colors ${
                  s.done
                    ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                    : "border-stone-200 bg-stone-50/50 text-stone-800 hover:border-stone-300"
                }`}
              >
                {s.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-stone-400 shrink-0" />
                )}
                <span className="truncate">{s.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Primary KPI Row (4 across on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="p-4 rounded-xl border border-stone-200 bg-white hover:border-stone-300 transition-colors flex flex-col justify-between"
          >
            <div className="text-[12px] text-stone-500 font-medium">{c.label}</div>
            <div
              className={`mt-2 text-[28px] font-semibold font-mono-data leading-none ${c.accent}`}
            >
              {c.value}
            </div>
            <div className="mt-2.5 text-[11.5px] text-stone-500">{c.sub}</div>
          </Link>
        ))}
      </div>

      {/* Extraction Quality Strip (aligned baselines, stacks cleanly on mobile) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between">
          <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
            Extraction confidence
          </div>
          <div className="mt-1.5 text-[18px] font-semibold font-mono-data text-stone-950">
            {k.avgConfidence}%
          </div>
        </div>
        <div className="flex flex-col justify-between sm:border-l sm:border-stone-100 sm:pl-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
            Flagged for human check
          </div>
          <div className="mt-1.5 text-[18px] font-semibold font-mono-data text-stone-950">
            {k.reviewRate}%
          </div>
        </div>
        <div className="flex flex-col justify-between sm:border-l sm:border-stone-100 sm:pl-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
            Fields edited by staff
          </div>
          <div className="mt-1.5 text-[18px] font-semibold font-mono-data text-stone-950">
            {k.extractionErrorRate}%
          </div>
        </div>
      </div>

      {/* Main Split: Active Queue + Recent Activity */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-stone-900">
              <Clock className="w-4 h-4 text-stone-400" />
              Needs Attention
            </div>
            <Link
              href="/app/cases"
              className="text-[12px] text-stone-500 hover:text-stone-950"
            >
              All cases →
            </Link>
          </div>
          {urgentCases.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="All caught up"
                description="No open cases right now. Upload a letter, COI, or invoice in the Inbox to open a new case."
                action={
                  <Link
                    href="/app/inbox"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141413] text-white text-[12.5px] font-medium"
                  >
                    Upload first document
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {urgentCases.map((c) => (
                <Link
                  key={c.id}
                  href={`/app/cases/${c.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-stone-50/80 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-data text-[11.5px] text-stone-500">
                        {c.case_number}
                      </span>
                      <StatusBadge value={c.priority} />
                      <span className="text-[11px] text-stone-400 sm:hidden">
                        {c.department}
                      </span>
                    </div>
                    <div className="text-[13px] font-medium text-stone-950 truncate mt-0.5">
                      {c.title}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className="text-[11.5px] text-stone-500 hidden sm:inline">
                      {c.department}
                    </span>
                    <StatusBadge value={c.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-stone-900">
              <FileText className="w-4 h-4 text-stone-400" />
              Recent Activity
            </div>
            <Link
              href="/app/audit"
              className="text-[12px] text-stone-500 hover:text-stone-950"
            >
              Full trail →
            </Link>
          </div>
          {data.recentAudit.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-stone-500">
              No activity recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {data.recentAudit.map((e) => (
                <div key={e.seq} className="px-4 py-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-stone-900">
                      {AUDIT_LABELS[e.action] ?? humanizeLabel(e.action)}
                    </span>
                    <span className="text-[11px] text-stone-400 font-mono-data">
                      #{e.seq}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5 text-[11.5px] text-stone-500">
                    <span className="truncate">{e.actor_label}</span>
                    <span className="shrink-0">{formatDateTime(e.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
