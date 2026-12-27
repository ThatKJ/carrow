"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, AlertTriangle, Check, ShieldCheck } from "lucide-react";
import {
  StatusBadge,
  PriorityLabel,
  dueLabel,
  formatDateTime,
  humanizeLabel,
} from "@/components/status-badge";
import { PageHeader, PageSkeleton, Panel, EmptyState, AlertBanner } from "@/components/ui";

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
  const figures = [
    {
      label: "Open cases",
      value: k.openCases,
      sub: k.overdueCases > 0 ? `${k.overdueCases} overdue` : `${k.closedCases} closed`,
      alert: k.overdueCases > 0,
      href: "/app/cases",
    },
    {
      label: "Needs approval",
      value: k.pendingApprovals,
      sub: k.quarantinedDocs > 0 ? `${k.quarantinedDocs} quarantined` : "All clear for review",
      alert: k.quarantinedDocs > 0,
      href: "/app/approvals",
    },
    {
      label: "Waiting on senders",
      value: k.activeTaskLinks,
      sub: k.activeTaskLinks === 1 ? "Active upload link" : "Active upload links",
      alert: false,
      href: "/app/cases?status=awaiting_external",
    },
    {
      label: "Documents received",
      value: k.totalDocs,
      sub: `${k.processingSuccessRate}% extracted cleanly`,
      alert: false,
      href: "/app/inbox",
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
    <div className="space-y-8">
      <PageHeader
        title="Today"
        description="Everything that arrived, what is waiting on people, and what needs your decision today."
        actions={
          <>
            <Link href="/app/audit" className="btn btn-secondary">
              {data.chain.valid ? (
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-700" />
              )}
              {data.chain.valid ? "Audit trail verified" : "Audit verification needed"}
              {data.chain.valid && (
                <span className="font-mono-data text-[12px] font-normal text-muted">
                  {data.chain.checkedCount}
                </span>
              )}
            </Link>
            <Link href="/app/inbox" className="btn btn-primary">
              Upload mail
            </Link>
          </>
        }
      />

      {k.quarantinedDocs > 0 && (
        <AlertBanner
          tone="error"
          action={
            <Link href="/app/approvals" className="btn btn-secondary btn-sm">
              Review now
            </Link>
          }
        >
          <strong className="font-semibold">{k.quarantinedDocs}</strong>{" "}
          {k.quarantinedDocs === 1 ? "document was" : "documents were"} held in security
          quarantine due to suspicious override instructions.
        </AlertBanner>
      )}

      {/* Onboarding, until all four milestones are complete */}
      {!hideGuide && doneSteps < onboardingSteps.length && (
        <Panel
          title={`Quick start, ${doneSteps} of ${onboardingSteps.length} complete`}
          action={
            <button
              onClick={() => setHideGuide(true)}
              className="text-[12.5px] text-muted hover:text-ink transition-colors rounded"
            >
              Dismiss
            </button>
          }
        >
          <p className="text-[13px] text-muted -mt-1.5">
            Complete one full correspondence-to-closure cycle in under 3 minutes.
          </p>
          <ol className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {onboardingSteps.map((s, i) => (
              <li key={s.label}>
                <Link
                  href={s.href}
                  className="h-full p-3.5 rounded-xl border border-line hover:border-line-strong hover:bg-surface transition-colors flex items-start gap-3 text-[13px] leading-[1.45]"
                >
                  <span
                    className={`w-5 h-5 rounded-full grid place-items-center shrink-0 font-mono-data text-[11px] ${
                      s.done ? "bg-ink text-white" : "border border-line-strong text-muted"
                    }`}
                  >
                    {s.done ? <Check className="w-3 h-3" strokeWidth={2.8} /> : i + 1}
                  </span>
                  <span className={s.done ? "text-muted" : "font-medium"}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      {/* One strip, four figures: hairlines do the separating */}
      <div className="panel overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px bg-line">
        {figures.map((f) => (
          <Link
            key={f.label}
            href={f.href}
            className="group bg-white hover:bg-surface transition-colors px-5 py-5 focus-visible:outline-offset-[-2px]"
          >
            <div className="flex items-center justify-between text-[13px] text-muted">
              {f.label}
              <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 transition group-hover:opacity-100 group-hover:translate-x-0" />
            </div>
            <div className="mt-2.5 text-[38px] leading-none font-semibold tracking-[-0.05em] tabular-nums">
              {f.value}
            </div>
            <div className={`mt-3 text-[12.5px] ${f.alert ? "text-rose-700 font-medium" : "text-muted"}`}>
              {f.sub}
            </div>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <Panel
          flush
          className="lg:col-span-8"
          title="Needs attention"
          action={
            <Link href="/app/cases" className="text-[13px] text-muted hover:text-ink transition-colors">
              All cases
            </Link>
          }
        >
          {urgentCases.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="All caught up"
                description="No open cases right now. Upload a letter, COI, or invoice in the Inbox to open a new case."
                action={
                  <Link href="/app/inbox" className="btn btn-primary">
                    Upload first document
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-line">
              {urgentCases.map((c) => {
                const due = dueLabel(c.deadline_at, c.status);
                return (
                  <Link
                    key={c.id}
                    href={`/app/cases/${c.id}`}
                    className="row-hover flex flex-col sm:flex-row sm:items-center gap-x-5 gap-y-2.5 px-5 py-4 focus-visible:outline-offset-[-2px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-medium tracking-[-0.01em] line-clamp-2 sm:truncate sm:block break-words">
                        {c.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-muted">
                        <span className="font-mono-data text-[12px]">{c.case_number}</span>
                        <span>{c.department}</span>
                        <PriorityLabel value={c.priority} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <span
                        className={`text-[12.5px] tabular-nums ${
                          due.overdue ? "text-rose-700 font-medium" : "text-muted"
                        }`}
                      >
                        {due.text}
                      </span>
                      <span className="sm:w-[134px] flex sm:justify-end">
                        <StatusBadge value={c.status} />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </Panel>

        <div className="lg:col-span-4 space-y-6">
          <Panel title="Extraction quality">
            <dl className="text-[13.5px]">
              {[
                ["Average confidence", `${k.avgConfidence}%`],
                ["Flagged for human check", `${k.reviewRate}%`],
                ["Fields edited by staff", `${k.extractionErrorRate}%`],
              ].map(([label, value], i) => (
                <div
                  key={label}
                  className={`flex items-baseline justify-between gap-3 py-2 ${i ? "border-t border-line" : ""}`}
                >
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel
            title="Recent activity"
            action={
              <Link href="/app/audit" className="text-[13px] text-muted hover:text-ink transition-colors">
                Full trail
              </Link>
            }
          >
            {data.recentAudit.length === 0 ? (
              <p className="text-[13px] text-muted">No activity recorded yet.</p>
            ) : (
              <ol className="mt-1">
                {data.recentAudit.map((e, i) => (
                  <li key={e.seq} className="relative pl-5 pb-4 last:pb-0">
                    {i < data.recentAudit.length - 1 && (
                      <span className="absolute left-[3px] top-3 bottom-[-6px] w-px bg-line" aria-hidden="true" />
                    )}
                    <span
                      className={`absolute left-0 top-[6px] w-[7px] h-[7px] rounded-full ${
                        e.action === "document.quarantined"
                          ? "bg-rose-600"
                          : e.action === "case.closed"
                            ? "bg-emerald-600"
                            : "bg-line-strong"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="text-[13px] font-medium">
                      {AUDIT_LABELS[e.action] ?? humanizeLabel(e.action)}
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[12px] text-muted">
                      <span className="truncate" title={e.actor_label}>
                        {e.actor_label.replace(/\s*\([^)]*@[^)]*\)\s*$/, "")}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatDateTime(e.created_at)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
