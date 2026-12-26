"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Link2,
  Send,
  FileText,
  Copy,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import {
  StatusBadge,
  formatDateTime,
  formatShortDate,
  formatDisplayValue,
} from "@/components/status-badge";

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
    return <div className="py-20 text-center text-[13px] text-zinc-500">Loading case…</div>;
  }
  if (!data) {
    return <div className="py-20 text-center text-[13px] text-zinc-500">Case not found.</div>;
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
      setMsg("Zero-login TaskLink generated. Copy it below (shown once).");
      setShowLinkForm(false);
      await load();
    }
  }

  async function revokeLink(linkId: string) {
    await fetch(`/api/task-links/${linkId}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Link
            href="/app/cases"
            className="mt-1 p-1.5 rounded-md border border-zinc-200 hover:bg-zinc-50 text-zinc-600"
            aria-label="Back to cases"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono-data text-[12px] text-zinc-500">
                {c.case_number}
              </span>
              <StatusBadge value={c.status} />
              <StatusBadge value={c.priority} />
            </div>
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-zinc-950 mt-0.5">
              {c.title}
            </h1>
            <p className="text-[13px] text-zinc-600 mt-0.5">{c.summary}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {c.status !== "closed" && (
            <button
              onClick={() => setShowLinkForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-200 bg-violet-50 text-violet-800 text-[12.5px] font-medium hover:bg-violet-100 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" /> New TaskLink
            </button>
          )}
          <a
            href={`/api/cases/${c.id}/export`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 text-[12.5px] hover:bg-stone-50"
          >
            <Download className="w-3.5 h-3.5" /> Export proof
          </a>
        </div>
      </div>

      {possibleDup && (
        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Possible related/duplicate case detected:{" "}
              <Link
                href={`/app/cases/${possibleDup.id}`}
                className="font-mono-data font-medium underline"
              >
                {possibleDup.case_number}
              </Link>{" "}
              ({possibleDup.title})
            </span>
          </div>
          <button
            onClick={() => patchCase({ dismissDuplicate: true }, "Duplicate warning dismissed.")}
            className="text-[12px] font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {createdUrl && (
        <div className="p-3.5 rounded-lg border border-violet-300 bg-violet-50 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold text-violet-900">
              Shareable zero-login TaskLink (token stored hashed — copy now)
            </div>
            <div className="font-mono-data text-[12px] text-violet-800 truncate mt-0.5">
              {createdUrl}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigator.clipboard?.writeText(createdUrl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-violet-700 text-white text-[12px] cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
            <a
              href={createdUrl}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded border border-violet-300 bg-white text-violet-800 text-[12px]"
            >
              Open →
            </a>
          </div>
        </div>
      )}

      {showLinkForm && (
        <form
          onSubmit={createTaskLink}
          className="p-4 rounded-lg border border-violet-200 bg-violet-50/40 space-y-3"
        >
          <div className="text-[13px] font-semibold text-zinc-900">
            Create Zero-Login External TaskLink
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Request title
              </label>
              <input
                required
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="e.g., Updated Certificate of Insurance"
                className="w-full px-3 py-1.5 rounded-md border border-stone-200 bg-white text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Recipient name
              </label>
              <input
                value={linkRecipient}
                onChange={(e) => setLinkRecipient(e.target.value)}
                placeholder="Vendor or tenant name"
                className="w-full px-3 py-1.5 rounded-md border border-stone-200 bg-white text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Recipient email (optional)
              </label>
              <input
                type="email"
                value={linkEmail}
                onChange={(e) => setLinkEmail(e.target.value)}
                placeholder="vendor@example.com"
                className="w-full px-3 py-1.5 rounded-md border border-stone-200 bg-white text-[13px]"
              />
            </div>
          </div>
          <textarea
            rows={3}
            value={linkItems}
            onChange={(e) => setLinkItems(e.target.value)}
            placeholder="One requested item per line…"
            className="w-full px-3 py-2 rounded-md border border-zinc-200 bg-white text-[12.5px]"
          />
          <div className="flex items-center justify-between">
            <label className="text-[12px] text-zinc-600 flex items-center gap-2">
              Expires in
              <input
                type="number"
                min={1}
                max={30}
                value={linkDays}
                onChange={(e) => setLinkDays(Number(e.target.value))}
                className="w-16 px-2 py-1 rounded border border-zinc-200 bg-white font-mono-data"
              />
              days
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowLinkForm(false)}
                className="px-3 py-1.5 text-[12.5px] text-zinc-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[12.5px] font-medium cursor-pointer"
              >
                Generate TaskLink
              </button>
            </div>
          </div>
        </form>
      )}

      {msg && (
        <div className="p-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-[12.5px] text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-2.5 rounded-md border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
          {err}
        </div>
      )}

      {/* Main Split */}
      {assistant && (
        <div className="p-4 rounded-xl border border-stone-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-stone-500">
                Next Obvious Action
              </span>
              <span
                className={`text-[10.5px] font-mono-data px-1.5 py-0.5 rounded ${
                  assistant.slaRisk.status === "overdue"
                    ? "bg-rose-100 text-rose-800"
                    : assistant.slaRisk.status === "at_risk"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {assistant.slaRisk.label}
              </span>
            </div>
            <div className="text-[14.5px] font-semibold text-stone-950">
              {assistant.nextAction.headline}
            </div>
            {assistant.nextAction.type !== "resolve_contradiction" && (
              <div className="text-[12.5px] text-stone-600">{assistant.nextAction.detail}</div>
            )}
            <div className="text-[11px] text-stone-400 pt-0.5">
              Advisory suggestion — verify against source documents below.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {assistant.nextAction.type === "resolve_contradiction" && documents[0] && (
              <Link
                href={`/app/documents/${documents[0].id}`}
                className="px-3.5 py-1.5 rounded-lg bg-rose-700 text-white text-[12.5px] font-medium hover:bg-rose-800"
              >
                Inspect conflicting doc →
              </Link>
            )}
            {assistant.nextAction.type === "decide_approval" && (
              <Link
                href="/app/approvals"
                className="px-3.5 py-1.5 rounded-lg bg-[#141413] text-white text-[12.5px] font-medium hover:bg-stone-800"
              >
                Review approval →
              </Link>
            )}
            {assistant.nextAction.type === "send_tasklink" && (
              <button
                onClick={() => setShowLinkForm(true)}
                className="px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-[12.5px] font-medium hover:bg-violet-800 cursor-pointer"
              >
                Request missing docs
              </button>
            )}
            {(assistant.slaRisk.status === "overdue" || assistant.slaRisk.status === "at_risk") &&
              c.priority !== "critical" && (
                <button
                  onClick={() => patchCase({ priority: "critical" }, "Escalated to Critical priority.")}
                  className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-700 text-[12px] font-medium hover:bg-rose-50 cursor-pointer"
                >
                  Escalate SLA
                </button>
              )}
          </div>
        </div>
      )}

      {contradictions.length > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-[12.5px] text-rose-900 space-y-1"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            Conflicting values found across linked documents
          </div>
          <ul className="list-disc list-inside text-rose-800 space-y-0.5">
            {contradictions.map((ct, idx) => (
              <li key={idx}>{ct.summary}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          {/* Observed Facts (Evidence-Linked) */}
          {observedFields.length > 0 && (
            <div className="p-4 rounded-xl border border-stone-200 bg-white">
              <div className="flex items-center justify-between mb-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Key Facts from Documents
                </div>
                <span className="text-[11px] text-stone-400">
                  Click any fact to inspect source highlight
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {observedFields.slice(0, 8).map((f) => {
                  const hasConflict = conflictingKeys.has(f.field_key);
                  return (
                    <Link
                      key={f.id}
                      href={`/app/documents/${f.document_id}`}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        hasConflict
                          ? "border-rose-300 bg-rose-50/40 hover:border-rose-400"
                          : "border-stone-200 bg-stone-50/40 hover:border-stone-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                        <span className="flex items-center gap-1.5">
                          {f.field_label}
                          {hasConflict && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                              Conflict
                            </span>
                          )}
                        </span>
                        <span className="font-mono-data">
                          {f.human_corrected ? "Verified" : `${Math.round(f.confidence * 100)}%`}
                        </span>
                      </div>
                      <div className="text-[13.5px] font-medium text-stone-950 truncate mt-0.5">
                        {formatDisplayValue(f.normalized_value || f.field_value)}
                      </div>
                      <div className="text-[10.5px] font-mono-data text-stone-400 truncate mt-0.5">
                        {f.filename} · p.{f.page_number}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Missing Info + Next Steps (hidden once case is sealed/closed) */}
          {c.status !== "closed" && (missingItems.length > 0 || suggestedSteps.length > 0) && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg border border-zinc-200 bg-white">
                <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-2">
                  Missing Information Detected
                </div>
                {missingItems.length === 0 ? (
                  <div className="text-[12.5px] text-emerald-700">No missing items flagged.</div>
                ) : (
                  <ul className="space-y-1.5 text-[12.5px] text-zinc-800">
                    {missingItems.map((m, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="p-4 rounded-lg border border-zinc-200 bg-white">
                <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-2">
                  Suggested Next Steps
                </div>
                <ol className="space-y-1.5 text-[12.5px] text-zinc-700 list-decimal list-inside">
                  {suggestedSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {/* Outbound Response Draft (hidden once case is closed) */}
          {c.status !== "closed" && (
          <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[13px] font-semibold text-zinc-900">
                Outbound Response Draft
              </div>
              <span className="text-[11px] text-zinc-500">
                Requires human approval before sending
              </span>
            </div>
            <textarea
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[12.5px] font-mono-data leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => patchCase({ draftResponse: draft }, "Draft response saved.")}
                className="px-3 py-1.5 rounded-md border border-zinc-200 text-[12.5px] text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Save draft
              </button>
              <button
                onClick={sendForApproval}
                disabled={!draft.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141413] text-white text-[12.5px] font-medium hover:bg-stone-800 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> Route for approval
              </button>
            </div>
          </div>
          )}

          {/* Linked Documents */}
          <div className="rounded-lg border border-zinc-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 text-[13px] font-semibold text-zinc-900">
              Linked Correspondence ({documents.length})
            </div>
            <div className="divide-y divide-zinc-200">
              {documents.length === 0 ? (
                <div className="p-6 text-center text-[12.5px] text-zinc-500">
                  No documents linked yet.
                </div>
              ) : (
                documents.map((d) => (
                  <Link
                    key={d.id}
                    href={`/app/documents/${d.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-zinc-900 truncate">
                          {d.filename}
                        </div>
                        <div className="text-[11px] font-mono-data text-zinc-500">
                          {d.channel} · {Math.round(d.overall_confidence * 100)}% conf ·{" "}
                          {formatDateTime(d.created_at)}
                        </div>
                      </div>
                    </div>
                    <StatusBadge value={d.status} />
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Case Timeline */}
          <div className="rounded-lg border border-zinc-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 text-[13px] font-semibold text-zinc-900">
              Case Timeline ({events.length})
            </div>
            <form onSubmit={addNote} className="p-3.5 border-b border-zinc-200 flex flex-wrap gap-2">
              <input
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Add internal note title…"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12.5px]"
              />
              <input
                value={noteDetail}
                onChange={(e) => setNoteDetail(e.target.value)}
                placeholder="Details (optional)"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12.5px]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px] font-medium hover:bg-zinc-50 cursor-pointer"
              >
                Log note
              </button>
            </form>
            <div className="divide-y divide-zinc-200">
              {events.map((ev) => (
                <div key={ev.id} className="px-4 py-3 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-900">{ev.title}</span>
                    <span className="text-[11px] font-mono-data text-zinc-400">
                      {formatDateTime(ev.created_at)}
                    </span>
                  </div>
                  {ev.detail && <div className="text-zinc-600 mt-0.5">{ev.detail}</div>}
                  <div className="text-[11px] text-zinc-400 mt-1">{ev.actor_label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Rail */}
        <div className="lg:col-span-4 space-y-4">
          {/* Metadata & Assignment */}
          <div className="p-4 rounded-lg border border-zinc-200 bg-white space-y-3 text-[12.5px]">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Assignment & Controls
            </div>
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Status</label>
              <select
                value={c.status}
                onChange={(e) => patchCase({ status: e.target.value }, "Status updated.")}
                className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white"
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
              <label className="block text-[11px] text-zinc-500 mb-1">Department</label>
              <select
                value={c.department}
                onChange={(e) => patchCase({ department: e.target.value }, "Department updated.")}
                className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Owner</label>
              <select
                value={c.owner_user_id ?? ""}
                onChange={(e) =>
                  patchCase({ ownerUserId: e.target.value || null }, "Owner assigned.")
                }
                className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white"
              >
                <option value="">Unassigned</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="pt-2 border-t border-zinc-100 space-y-1 text-[12px]">
              <div className="flex justify-between">
                <span className="text-zinc-500">Sender</span>
                <span className="text-zinc-900 truncate max-w-[180px]">{c.sender_name || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Reference #</span>
                <span className="font-mono-data text-zinc-900">{c.reference_number || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">SLA Deadline</span>
                <span className="font-mono-data text-zinc-900">{formatShortDate(c.deadline_at)}</span>
              </div>
            </div>
          </div>

          {/* TaskLinks */}
          <div className="p-4 rounded-lg border border-zinc-200 bg-white space-y-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              External TaskLinks ({taskLinks.length})
            </div>
            {taskLinks.length === 0 ? (
              <div className="text-[12px] text-zinc-500">
                No external links issued yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {taskLinks.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-md border border-zinc-200 bg-zinc-50 text-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-900 truncate">{t.title}</span>
                      <StatusBadge value={t.status} />
                    </div>
                    <div className="font-mono-data text-[10.5px] text-zinc-500 mt-1">
                      {t.token_preview} · {t.view_count} views · exp {formatShortDate(t.expires_at)}
                    </div>
                    {t.submission_note && (
                      <div className="mt-1.5 text-zinc-700 bg-white p-2 rounded border border-zinc-200">
                        {t.submission_note}
                      </div>
                    )}
                    {t.status === "active" && (
                      <button
                        onClick={() => revokeLink(t.id)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-rose-700 hover:underline cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> Revoke link
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Approvals on Case */}
          <div className="p-4 rounded-lg border border-zinc-200 bg-white space-y-2">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Approvals ({approvals.length})
            </div>
            {approvals.length === 0 ? (
              <div className="text-[12px] text-zinc-500">No approval requests.</div>
            ) : (
              approvals.map((a) => (
                <Link
                  key={a.id}
                  href="/app/approvals"
                  className="block p-2 rounded border border-zinc-200 hover:bg-zinc-50 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{a.title}</span>
                    <StatusBadge value={a.status} />
                  </div>
                </Link>
              ))
            )}
          </div>

          {/* Close Case */}
          {c.status !== "closed" ? (
            <div className="p-4 rounded-lg border border-zinc-200 bg-white space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Complete & Close Case
                </div>
                <span
                  className={`text-[10.5px] font-mono-data px-1.5 py-0.5 rounded ${
                    closureCheck.allowed
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {closureCheck.allowed ? "Gate clear" : `${closureCheck.blockers.length} blocker(s)`}
                </span>
              </div>
              {!closureCheck.allowed && (
                <ul className="p-2.5 rounded-md border border-amber-200 bg-amber-50 text-[11.5px] text-amber-900 space-y-1 list-disc list-inside">
                  {closureCheck.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
              <textarea
                rows={2}
                value={closeSummary}
                onChange={(e) => setCloseSummary(e.target.value)}
                placeholder="Completion summary for audit record…"
                className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12px]"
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
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-md bg-emerald-700 text-white text-[12.5px] font-medium hover:bg-emerald-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Close case with proof
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/60 space-y-1.5 text-[12px]">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Verified Case Completion Proof
              </div>
              <p className="text-emerald-800">
                {c.completion_summary || "Case completed and sealed in the audit ledger."}
              </p>
              <a
                href={`/api/cases/${c.id}/export`}
                className="inline-flex items-center gap-1 text-emerald-900 font-medium underline pt-1"
              >
                <Download className="w-3 h-3" /> Download audit proof JSON
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
