"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileText,
  Link2,
  LockKeyhole,
  Sparkles,
} from "lucide-react";
import {
  StatusBadge,
  PriorityLabel,
  formatDateTime,
  formatShortDate,
  formatDisplayValue,
  humanizeLabel,
} from "@/components/status-badge";
import { AlertBanner, BackLink, Confidence, EmptyState, PageSkeleton, Panel } from "@/components/ui";

interface CasePayload {
  caseItem: {
    id: string;
    case_number: string;
    title: string;
    summary: string | null;
    status: string;
    priority: string;
    department: string;
    owner_user_id: string | null;
    sender_name: string | null;
    sender_email: string | null;
    reference_number: string | null;
    deadline_at: string | null;
    missing_items_json: string;
    suggested_steps_json: string;
    draft_response: string | null;
    completion_summary: string | null;
  };
  documents: Array<{
    id: string;
    filename: string;
    status: string;
    intent: string | null;
    language: string | null;
    overall_confidence: number;
    channel: string;
    created_at: string;
  }>;
  events: Array<{
    id: string;
    event_type: string;
    title: string;
    detail: string | null;
    actor_label: string;
    created_at: string;
  }>;
  approvals: Array<{
    id: string;
    approval_type: string;
    title: string;
    status: string;
    decided_by: string | null;
    created_at: string;
  }>;
  taskLinks: Array<{
    id: string;
    token_preview: string;
    title: string;
    recipient_name: string | null;
    recipient_email: string | null;
    requested_items_json: string;
    status: string;
    submission_note: string | null;
    submitted_document_id: string | null;
    view_count: number;
    expires_at: string;
    created_at: string;
  }>;
  teamMembers: Array<{ id: string; name: string; email: string; role: string }>;
  possibleDup: { id: string; case_number: string; title: string; status: string } | null;
  observedFields: Array<{
    id: string;
    document_id: string;
    filename: string;
    field_key: string;
    field_label: string;
    field_value: string | null;
    normalized_value: string | null;
    confidence: number;
    page_number: number;
    human_corrected: number;
  }>;
  contradictions: Array<{
    fieldKey: string;
    fieldLabel: string;
    severity: "warning" | "high";
    summary: string;
  }>;
  closureCheck: {
    allowed: boolean;
    reason?: string;
    blockers: string[];
  };
  assistant?: {
    nextAction: {
      type: string;
      headline: string;
      detail: string;
    };
    slaRisk: {
      status: "completed" | "on_track" | "at_risk" | "overdue";
      hoursRemaining: number | null;
      label: string;
    };
    blockedReason: string | null;
    advisoryLabel: string;
  };
}

const DEPARTMENTS = [
  "Operations",
  "Claims",
  "Finance",
  "Legal",
  "Logistics",
  "Compliance",
  "People Ops",
];

type ObservedField = CasePayload["observedFields"][number];

/** "On track, 20 days left" instead of a raw hour count. */
function slaText(sla: NonNullable<CasePayload["assistant"]>["slaRisk"]): string {
  if (sla.hoursRemaining === null) return sla.label;
  const h = Math.abs(sla.hoursRemaining);
  const span = h >= 48 ? `${Math.round(h / 24)} days` : `${h} ${h === 1 ? "hour" : "hours"}`;
  if (sla.status === "overdue") return `Overdue by ${span}`;
  return `${sla.status === "at_risk" ? "At risk" : "On track"}, ${span} left`;
}

function moneyOf(f: ObservedField): number | null {
  const m = (f.normalized_value ?? "").match(/^[A-Z]{3}\s+(-?[0-9]+(?:\.[0-9]+)?)$/);
  return m ? Number(m[1]) : null;
}

const displayOf = (f: ObservedField) => formatDisplayValue(f.normalized_value || f.field_value);

/** One row per fact; each distinct value keeps its best-supported source. */
function groupFacts(fields: ObservedField[]) {
  const byKey = new Map<string, { key: string; label: string; values: Array<{ best: ObservedField; sources: number }> }>();
  for (const f of fields) {
    const g = byKey.get(f.field_key) ?? { key: f.field_key, label: f.field_label, values: [] };
    const same = g.values.find((v) => displayOf(v.best) === displayOf(f));
    if (same) {
      same.sources += 1;
      if (f.human_corrected > same.best.human_corrected || f.confidence > same.best.confidence) same.best = f;
    } else g.values.push({ best: f, sources: 1 });
    byKey.set(f.field_key, g);
  }
  return [...byKey.values()];
}

const factHref = (f: ObservedField) => `/app/documents/${f.document_id}?field=${f.id}`;

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<CasePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteDetail, setNoteDetail] = useState("");
  const [closeSummary, setCloseSummary] = useState("");

  // TaskLink creator
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkTitle, setLinkTitle] = useState("Supporting documents requested");
  const [linkRecipient, setLinkRecipient] = useState("");
  const [linkEmail, setLinkEmail] = useState("");
  const [linkItems, setLinkItems] = useState("");
  const [linkDays, setLinkDays] = useState(7);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/cases/${id}`);
    if (res.ok) {
      const json = (await res.json()) as CasePayload;
      setData(json);
      setDraft(json.caseItem.draft_response ?? "");
      setCloseSummary(json.caseItem.completion_summary ?? "");
      const missing = JSON.parse(json.caseItem.missing_items_json || "[]") as string[];
      if (missing.length > 0) setLinkItems(missing.join("\n"));
      else setLinkItems("Signed supporting documentation\nAny relevant reference numbers");
      if (json.caseItem.sender_name) setLinkRecipient(json.caseItem.sender_name);
      if (json.caseItem.sender_email) setLinkEmail(json.caseItem.sender_email);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <PageSkeleton rows={6} />;
  }
  if (!data) {
    return (
      <EmptyState
        title="Case not found"
        description="It may belong to another workspace, or the link may be incomplete."
        action={
          <Link href="/app/cases" className="btn btn-primary">
            Browse cases
          </Link>
        }
      />
    );
  }

  const {
    caseItem: c,
    documents,
    events,
    approvals,
    taskLinks,
    teamMembers,
    possibleDup,
    observedFields = [],
    contradictions = [],
    closureCheck = { allowed: true, blockers: [] },
    assistant,
  } = data;
  const missingItems = JSON.parse(c.missing_items_json || "[]") as string[];
  const rawSteps = JSON.parse(c.suggested_steps_json || "[]") as string[];
  const hasActiveLink = taskLinks.some((t) => t.status === "active");
  const hasPendingApproval = approvals.some((a) => a.status === "pending");
  // Dynamically hide stale steps that have already been initiated
  const suggestedSteps = rawSteps.filter((s) => {
    const low = s.toLowerCase();
    if (hasActiveLink && low.includes("tasklink")) return false;
    if (hasPendingApproval && low.includes("approval")) return false;
    return true;
  });
  const conflictingKeys = new Set(contradictions.map((ct) => ct.fieldKey));

  async function patchCase(body: Record<string, unknown>, okMsg: string) {
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/cases/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Update failed.");
    else {
      setMsg(okMsg);
      await load();
    }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    const res = await fetch(`/api/cases/${id}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: noteTitle, detail: noteDetail }),
    });
    if (res.ok) {
      setNoteTitle("");
      setNoteDetail("");
      await load();
    }
  }

  async function sendForApproval() {
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/cases/${id}/approvals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        approvalType: "outbound_response",
        title: `Approve outbound response — ${c.case_number}`,
        proposedPayload: draft,
        rationale: "Drafted correspondence routed for human sign-off prior to sending.",
      }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not submit for approval.");
    else {
      setMsg("Draft submitted to Human Approval Centre.");
      await load();
    }
  }

  async function createTaskLink(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const items = linkItems
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch(`/api/cases/${id}/task-links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: linkTitle,
        recipientName: linkRecipient || undefined,
        recipientEmail: linkEmail || undefined,
        requestedItems: items.length ? items : ["Supporting documentation"],
        expiresInDays: linkDays,
      }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not create TaskLink.");
    else {
      setCreatedUrl(json.url);
      setCopied(false);
      setMsg("Zero-login TaskLink generated. Copy it below (shown once).");
      setShowLinkForm(false);
      await load();
    }
  }

  async function revokeLink(linkId: string) {
    await fetch(`/api/task-links/${linkId}`, { method: "DELETE" });
    await load();
  }

  const closed = c.status === "closed";
  const facts = groupFacts(observedFields);
  const conflicts = contradictions.map((ct) => {
    // Oldest source first, so the later document reads as the change
    const sources = observedFields.filter((f) => f.field_key === ct.fieldKey).reverse();
    const distinct = sources.filter(
      (f, i) => sources.findIndex((o) => displayOf(o) === displayOf(f)) === i
    );
    const [a, b] = [distinct[0], distinct[1]];
    const ma = a ? moneyOf(a) : null;
    const mb = b ? moneyOf(b) : null;
    return { ...ct, distinct, delta: distinct.length === 2 && ma !== null && mb !== null ? mb - ma : null };
  });
  const sla = assistant?.slaRisk;
  const slaUrgent = sla?.status === "overdue" || sla?.status === "at_risk";

  return (
    <div className="space-y-6">
      <BackLink href="/app/cases" label="Cases" />

      <div className="!-mt-2 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-[760px]">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-mono-data text-[13px] text-muted">{c.case_number}</span>
            <StatusBadge value={c.status} />
            {!closed && <PriorityLabel value={c.priority} />}
          </div>
          <h1 className="page-title mt-2.5 break-words">{c.title}</h1>
          {c.summary && (
            <p className="text-[14px] leading-[1.55] text-muted mt-1.5 break-words">{c.summary}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!closed && (
            <button
              onClick={() => setShowLinkForm((v) => !v)}
              aria-expanded={showLinkForm}
              className="btn btn-secondary"
            >
              <Link2 className="w-3.5 h-3.5" /> New TaskLink
            </button>
          )}
          <a href={`/api/cases/${c.id}/export`} className="btn btn-secondary">
            <Download className="w-3.5 h-3.5" /> Export proof
          </a>
        </div>
      </div>

      {/* The notch: one obsidian surface that always says what happens next */}
      {closed ? (
        <section className="notch rounded-[20px] p-5 sm:p-7 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div className="flex items-start gap-4 min-w-0 flex-1 basis-[300px]">
            <span className="w-11 h-11 shrink-0 rounded-full bg-emerald-400/15 grid place-items-center">
              <LockKeyhole className="w-5 h-5 text-emerald-300" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[19px] leading-[1.25] font-semibold tracking-[-0.025em]">
                Closed and sealed with proof
              </h2>
              <p className="mt-1.5 text-[14px] leading-[1.55] text-white/70 max-w-[620px]">
                {c.completion_summary || "Case completed and sealed in the audit ledger."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/app/audit" className="btn btn-inverse-ghost">
              View audit trail
            </Link>
            <a href={`/api/cases/${c.id}/export`} className="btn btn-inverse">
              <Download className="w-3.5 h-3.5" /> Download proof
            </a>
          </div>
        </section>
      ) : (
        assistant && (
          <section
            aria-label="Suggested next action"
            className="notch rounded-[20px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-5"
          >
            <div className="min-w-0 flex-1 basis-[300px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
                <span className="text-steel">Next action</span>
                <span className="inline-flex items-center gap-1.5 text-white/70">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      sla?.status === "overdue"
                        ? "bg-rose-500"
                        : sla?.status === "at_risk"
                          ? "bg-amber-400"
                          : "bg-emerald-400"
                    }`}
                  />
                  {sla && slaText(sla)}
                </span>
              </div>
              <h2 className="mt-2 text-[20px] leading-[1.25] font-semibold tracking-[-0.028em]">
                {conflicts.length === 1
                  ? "Reconcile one contradiction between documents"
                  : assistant.nextAction.headline}
              </h2>
              {assistant.nextAction.type !== "resolve_contradiction" && (
                <p className="mt-1 text-[14px] leading-[1.55] text-white/70">
                  {assistant.nextAction.detail}
                </p>
              )}
              <p className="mt-1.5 text-[12.5px] text-white/60">
                Advisory suggestion. Verify against the source documents below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {slaUrgent && c.priority !== "critical" && (
                <button
                  onClick={() => patchCase({ priority: "critical" }, "Escalated to Critical priority.")}
                  className="btn btn-inverse-ghost"
                >
                  Escalate SLA
                </button>
              )}
              {assistant.nextAction.type === "resolve_contradiction" && documents[0] && (
                <Link
                  href={
                    conflicts[0]?.distinct.length
                      ? factHref(conflicts[0].distinct[conflicts[0].distinct.length - 1])
                      : `/app/documents/${documents[0].id}`
                  }
                  className="btn btn-inverse"
                >
                  Inspect conflicting document <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
              {assistant.nextAction.type === "decide_approval" && (
                <Link href="/app/approvals" className="btn btn-inverse">
                  Review approval <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
              {assistant.nextAction.type === "send_tasklink" && (
                <button onClick={() => setShowLinkForm(true)} className="btn btn-inverse">
                  Request missing documents
                </button>
              )}
            </div>
          </section>
        )
      )}

      {msg && <AlertBanner tone="success">{msg}</AlertBanner>}
      {err && <AlertBanner tone="error">{err}</AlertBanner>}

      {createdUrl && (
        <div className="rounded-[var(--radius-panel)] border border-steel/60 bg-steel-soft p-5 flex flex-wrap items-center justify-between gap-4 animate-subtle">
          <div className="min-w-0 flex-1 basis-[260px]">
            <div className="panel-title">Your TaskLink is ready. Copy it now, it is shown once.</div>
            <div className="mt-1.5 font-mono-data text-[13px] text-ink-soft break-all">{createdUrl}</div>
          </div>
          <div className="flex items-center gap-2">
            <a href={createdUrl} target="_blank" rel="noreferrer" className="btn btn-secondary">
              Preview
            </a>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(createdUrl).then(() => setCopied(true));
              }}
              className="btn btn-primary"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
      )}

      {showLinkForm && (
        <form onSubmit={createTaskLink} className="panel p-5 sm:p-6 animate-subtle">
          <h2 className="panel-title">New TaskLink</h2>
          <p className="mt-1 text-[13px] text-muted">
            The recipient uploads straight into this case. No account, no fee.
          </p>
          <div className="mt-5 grid md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tl-title" className="field-label">Request title</label>
              <input
                id="tl-title"
                required
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="Updated Certificate of Insurance"
                className="field w-full"
              />
            </div>
            <div>
              <label htmlFor="tl-name" className="field-label">Recipient name</label>
              <input
                id="tl-name"
                value={linkRecipient}
                onChange={(e) => setLinkRecipient(e.target.value)}
                placeholder="Vendor or tenant name"
                className="field w-full"
              />
            </div>
            <div>
              <label htmlFor="tl-email" className="field-label">Recipient email (optional)</label>
              <input
                id="tl-email"
                type="email"
                value={linkEmail}
                onChange={(e) => setLinkEmail(e.target.value)}
                placeholder="vendor@example.com"
                className="field w-full"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="tl-items" className="field-label">Requested items, one per line</label>
              <textarea
                id="tl-items"
                rows={3}
                value={linkItems}
                onChange={(e) => setLinkItems(e.target.value)}
                className="field w-full"
              />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <label className="text-[13px] text-muted flex items-center gap-2.5">
              Expires in
              <input
                type="number"
                min={1}
                max={30}
                value={linkDays}
                onChange={(e) => setLinkDays(Number(e.target.value))}
                className="field w-[68px] tabular-nums"
              />
              days
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowLinkForm(false)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Generate TaskLink
              </button>
            </div>
          </div>
        </form>
      )}

      {possibleDup && (
        <AlertBanner
          tone="warning"
          action={
            <button
              onClick={() => patchCase({ dismissDuplicate: true }, "Duplicate warning dismissed.")}
              className="btn btn-secondary btn-sm"
            >
              Dismiss
            </button>
          }
        >
          This may duplicate{" "}
          <Link href={`/app/cases/${possibleDup.id}`} className="text-link font-mono-data">
            {possibleDup.case_number}
          </Link>{" "}
          ({possibleDup.title}).
        </AlertBanner>
      )}

      {conflicts.length > 0 && (
        <section role="alert" className="panel overflow-hidden !border-rose-200">
          <h2 className="px-5 py-3.5 panel-title bg-rose-50/60 border-b border-rose-200">
            Conflicting values across linked documents
          </h2>
          <div className="divide-y divide-line">
            {conflicts.map((ct, idx) =>
              ct.distinct.length >= 2 ? (
                <div key={idx} className="p-5">
                  <div className="text-[13px] text-muted">{ct.fieldLabel}</div>
                  <div
                    className={`mt-3 grid items-stretch gap-3 ${
                      ct.distinct.length === 2 ? "sm:grid-cols-[1fr_auto_1fr]" : "sm:grid-cols-2 lg:grid-cols-3"
                    }`}
                  >
                    {ct.distinct.map((f, i) => (
                      <React.Fragment key={f.id}>
                        {i === 1 && ct.distinct.length === 2 && (
                          <div className="flex items-center justify-center px-2">
                            <span className="h-8 px-3 rounded-full bg-rose-700 text-white text-[13px] font-medium tabular-nums inline-flex items-center">
                              {ct.delta !== null
                                ? `${ct.delta > 0 ? "+" : "−"}$${Math.abs(ct.delta).toLocaleString("en-US", { minimumFractionDigits: 2 })}`
                                : "Differs"}
                            </span>
                          </div>
                        )}
                        <Link
                          href={factHref(f)}
                          className="group min-w-0 rounded-xl border border-line px-4 py-3.5 hover:border-line-strong hover:bg-surface transition-colors"
                        >
                          <div className="text-[22px] leading-tight font-semibold tracking-[-0.035em] tabular-nums break-words">
                            {displayOf(f)}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-3 text-[12px] text-muted">
                            <span className="font-mono-data truncate">{f.filename}</span>
                            <span className="shrink-0 group-hover:text-ink">Page {f.page_number}</span>
                          </div>
                        </Link>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ) : (
                <p key={idx} className="px-5 py-4 text-[13.5px] leading-[1.55]">{ct.summary}</p>
              )
            )}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="min-w-0 lg:col-span-8 space-y-6">
          {/* Evidence: read from documents, always cited */}
          {facts.length > 0 && (
            <Panel
              flush
              title="Evidence from the documents"
              action={<span className="text-[12.5px] text-muted">Select a fact to see it on the scan</span>}
            >
              <div className="divide-y divide-line">
                {facts.map((g) =>
                  g.values.map(({ best: f, sources }, i) => {
                    const conflict = conflictingKeys.has(g.key);
                    return (
                      <Link
                        key={f.id}
                        href={factHref(f)}
                        className="row-hover group grid grid-cols-[1fr_auto] sm:grid-cols-[128px_minmax(0,1fr)_minmax(0,150px)_72px] items-center gap-x-4 gap-y-1 px-5 py-3 focus-visible:outline-offset-[-2px]"
                      >
                        <span className="col-span-2 sm:col-span-1 text-[13px] text-muted">
                          {i === 0 && g.label}
                        </span>
                        <span className="min-w-0 text-[14px] font-medium tracking-[-0.01em] tabular-nums break-words">
                          <span className={conflict ? "text-rose-700" : ""}>{displayOf(f)}</span>
                          {conflict && (
                            <span className="ml-2 text-[12px] font-medium text-rose-700">Conflict</span>
                          )}
                        </span>
                        <span className="hidden sm:block text-[12px] text-muted truncate group-hover:text-ink transition-colors" title={`${f.filename}, page ${f.page_number}`}>
                          {sources > 1 ? `${sources} documents agree` : f.filename}
                        </span>
                        <span className="flex items-center justify-self-end">
                          {f.human_corrected ? (
                            <span className="inline-flex items-center gap-1 text-[12px] text-emerald-800">
                              <Check className="w-3 h-3" strokeWidth={2.6} /> Verified
                            </span>
                          ) : (
                            <Confidence value={f.confidence} />
                          )}
                        </span>
                      </Link>
                    );
                  })
                )}
              </div>
            </Panel>
          )}

          {/* Suggestions: visibly provisional, never styled like evidence */}
          {!closed && (missingItems.length > 0 || suggestedSteps.length > 0 || draft || !hasPendingApproval) && (
            <section className="rounded-[var(--radius-panel)] border border-dashed border-steel bg-steel-soft/45 p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="panel-title inline-flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-steel-ink" /> Suggested by Carrow
                </h2>
                <span className="text-[12.5px] text-steel-ink">Not evidence. Check before acting.</span>
              </div>

              {(missingItems.length > 0 || suggestedSteps.length > 0) && (
                <div className="mt-4 grid md:grid-cols-2 gap-x-8 gap-y-5">
                  <div>
                    <h3 className="text-[13px] font-medium">Missing information</h3>
                    {missingItems.length === 0 ? (
                      <p className="mt-2 text-[13.5px] text-muted">No missing items flagged.</p>
                    ) : (
                      <ul className="mt-2 space-y-2 text-[13.5px] leading-[1.5]">
                        {missingItems.map((m, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                            <span className="min-w-0 break-words">{m}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {suggestedSteps.length > 0 && (
                    <div>
                      <h3 className="text-[13px] font-medium">Next steps</h3>
                      <ol className="mt-2 space-y-2 text-[13.5px] leading-[1.5]">
                        {suggestedSteps.map((s, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="font-mono-data text-[12px] leading-[20px] text-muted shrink-0">{i + 1}</span>
                            <span className="min-w-0 break-words">{s}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <label htmlFor="draft" className="field-label">Draft reply</label>
                  <span className="text-[12.5px] text-muted mb-1.5">Requires human approval before sending</span>
                </div>
                <textarea
                  id="draft"
                  rows={8}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="field w-full !text-[14px] !leading-[1.65] !p-4"
                />
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    onClick={() => patchCase({ draftResponse: draft }, "Draft response saved.")}
                    className="btn btn-secondary"
                  >
                    Save draft
                  </button>
                  <button onClick={sendForApproval} disabled={!draft.trim()} className="btn btn-primary">
                    Route for approval
                  </button>
                </div>
              </div>
            </section>
          )}

          <Panel flush title="Linked correspondence" count={documents.length}>
            <div className="divide-y divide-line">
              {documents.length === 0 ? (
                <p className="px-5 py-6 text-[13.5px] text-muted">No documents linked yet.</p>
              ) : (
                documents.map((d) => (
                  <Link
                    key={d.id}
                    href={`/app/documents/${d.id}`}
                    className="row-hover flex items-center justify-between gap-3 px-5 py-3.5 focus-visible:outline-offset-[-2px]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-8 h-10 shrink-0 rounded-[4px] border border-line bg-white shadow-panel grid place-items-center">
                        <FileText className="w-3.5 h-3.5 text-muted" strokeWidth={1.7} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate">{d.filename}</div>
                        <div className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted tabular-nums">
                          <span>{humanizeLabel(d.channel)}</span>
                          <span>{Math.round(d.overall_confidence * 100)}% confidence</span>
                          <span>{formatDateTime(d.created_at)}</span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge value={d.status} />
                  </Link>
                ))
              )}
            </div>
          </Panel>

          <Panel title="Timeline" count={events.length}>
            <form onSubmit={addNote} className="grid sm:grid-cols-[1fr_1fr_auto] gap-2">
              <input
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                aria-label="Note title"
                placeholder="Add an internal note"
                className="field w-full min-w-0"
              />
              <input
                value={noteDetail}
                onChange={(e) => setNoteDetail(e.target.value)}
                aria-label="Note details"
                placeholder="Details (optional)"
                className="field w-full min-w-0"
              />
              <button type="submit" disabled={!noteTitle.trim()} className="btn btn-secondary">
                Log note
              </button>
            </form>
            <ol className="mt-6">
              {events.map((ev, i) => {
                const risk = /contradiction|quarantin|reject/i.test(ev.title);
                return (
                  <li key={ev.id} className="relative pl-7 pb-6 last:pb-0">
                    {i < events.length - 1 && (
                      <span className="absolute left-[5px] top-4 bottom-[-4px] w-px bg-line" aria-hidden="true" />
                    )}
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-[5px] w-[11px] h-[11px] rounded-full border-2 bg-white ${
                        risk ? "border-rose-600" : i === 0 ? "border-ink" : "border-line-strong"
                      }`}
                    />
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className="min-w-0 text-[13.5px] font-medium break-words">{ev.title}</span>
                      <time className="text-[12px] text-muted tabular-nums">{formatDateTime(ev.created_at)}</time>
                    </div>
                    {ev.detail && (
                      <p className="mt-1 text-[13px] leading-[1.55] text-muted break-words">{ev.detail}</p>
                    )}
                    <div className="mt-1 text-[12px] text-muted break-words">{ev.actor_label}</div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>

        <div className="min-w-0 lg:col-span-4 space-y-6">
          {!closed && (
            <Panel
              title="Path to closure"
              action={
                <span className={`text-[12.5px] font-medium ${closureCheck.allowed ? "text-emerald-800" : "text-amber-800"}`}>
                  {closureCheck.allowed
                    ? "Ready to close"
                    : `${closureCheck.blockers.length} ${closureCheck.blockers.length === 1 ? "blocker" : "blockers"}`}
                </span>
              }
            >
              {!closureCheck.allowed && (
                <ul className="mb-4 space-y-2.5 text-[13px] leading-[1.5]">
                  {closureCheck.blockers.map((b, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-[3px] w-3.5 h-3.5 rounded-full border-[1.5px] border-amber-600 shrink-0" />
                      {b}
                    </li>
                  ))}
                </ul>
              )}
              <label htmlFor="close-summary" className="field-label">Completion summary</label>
              <textarea
                id="close-summary"
                rows={2}
                value={closeSummary}
                onChange={(e) => setCloseSummary(e.target.value)}
                placeholder="What was decided, for the audit record"
                className="field w-full"
              />
              <button
                disabled={!closureCheck.allowed}
                onClick={() =>
                  patchCase(
                    {
                      status: "closed",
                      completionSummary:
                        closeSummary.trim() || "Case completed and archived with verified evidence.",
                    },
                    "Case closed with audit summary."
                  )
                }
                className="btn btn-primary w-full mt-3 h-10"
              >
                Close case with proof
              </button>
            </Panel>
          )}

          <Panel title="Assignment">
            <div className="space-y-3.5">
              <div>
                <label htmlFor="f-status" className="field-label">Status</label>
                <select
                  id="f-status"
                  value={c.status}
                  onChange={(e) => patchCase({ status: e.target.value }, "Status updated.")}
                  className="field w-full"
                >
                  <option value="open">Open</option>
                  <option value="in_review">In review</option>
                  <option value="awaiting_external">Awaiting external</option>
                  <option value="awaiting_approval">Awaiting approval</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label htmlFor="f-dept" className="field-label">Department</label>
                <select
                  id="f-dept"
                  value={c.department}
                  onChange={(e) => patchCase({ department: e.target.value }, "Department updated.")}
                  className="field w-full"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="f-owner" className="field-label">Owner</label>
                <select
                  id="f-owner"
                  value={c.owner_user_id ?? ""}
                  onChange={(e) => patchCase({ ownerUserId: e.target.value || null }, "Owner assigned.")}
                  className="field w-full"
                >
                  <option value="">Unassigned</option>
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <dl className="mt-5 pt-3 border-t border-line text-[13px]">
              {[
                ["Sender", c.sender_name || "—"],
                ["Reference", c.reference_number || "—"],
                ["SLA deadline", formatShortDate(c.deadline_at)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5">
                  <dt className="text-muted shrink-0">{k}</dt>
                  <dd className="min-w-0 truncate tabular-nums" title={v}>{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="TaskLinks" count={taskLinks.length}>
            {taskLinks.length === 0 ? (
              <p className="text-[13px] text-muted">No external links issued yet.</p>
            ) : (
              <div className="divide-y divide-line -my-3">
                {taskLinks.map((t) => (
                  <div key={t.id} className="py-3.5">
                    <div className="text-[13.5px] font-medium leading-[1.4] break-words">{t.title}</div>
                    {t.recipient_name && (
                      <div className="mt-0.5 text-[12.5px] text-muted">{t.recipient_name}</div>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-muted tabular-nums">
                      <StatusBadge value={t.status} />
                      <span>{t.view_count} {t.view_count === 1 ? "view" : "views"}</span>
                      <span>Expires {formatShortDate(t.expires_at)}</span>
                    </div>
                    <div className="mt-2 font-mono-data text-[12px] text-muted">{t.token_preview}</div>
                    {t.submission_note && (
                      <div className="mt-2.5 px-3 py-2.5 rounded-xl bg-surface text-[13px] leading-[1.5] break-words">
                        {t.submission_note}
                      </div>
                    )}
                    {t.status === "active" && (
                      <button
                        onClick={() => revokeLink(t.id)}
                        className="mt-2 text-[12.5px] font-medium text-rose-700 hover:underline underline-offset-4 rounded"
                      >
                        Revoke link
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Approvals" count={approvals.length}>
            {approvals.length === 0 ? (
              <p className="text-[13px] text-muted">No approval requests.</p>
            ) : (
              <div className="divide-y divide-line -my-3">
                {approvals.map((a) => (
                  <Link key={a.id} href="/app/approvals" className="group block py-3.5 rounded">
                    <div className="text-[13.5px] font-medium leading-[1.4] break-words group-hover:underline underline-offset-4 decoration-line-strong">
                      {a.title}
                    </div>
                    <div className="mt-2">
                      <StatusBadge value={a.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
