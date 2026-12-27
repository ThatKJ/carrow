"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { StatusBadge, formatDateTime } from "@/components/status-badge";
import { AlertBanner, EmptyState, PageHeader, PageSkeleton, Segmented } from "@/components/ui";

const FILTERS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

interface ApprovalRow {
  id: string;
  case_id: string | null;
  case_number: string | null;
  document_id: string | null;
  document_filename: string | null;
  approval_type: string;
  title: string;
  proposed_payload: string | null;
  rationale: string | null;
  evidence_summary: string | null;
  status: string;
  requested_by: string;
  decided_by: string | null;
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export default function ApprovalsPage() {
  const [items, setItems] = useState<ApprovalRow[]>([]);
  const [filter, setFilter] = useState<Filter>("pending");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [payloadEdits, setPayloadEdits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  // Shown on the card it belongs to, so it is never off-screen
  const [err, setErr] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/approvals?status=${filter}`);
    if (res.ok) {
      const json = await res.json();
      const rows = (json.approvals ?? []) as ApprovalRow[];
      setItems(rows);
      const pMap: Record<string, string> = {};
      for (const r of rows) pMap[r.id] = r.proposed_payload ?? "";
      setPayloadEdits(pMap);
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(id: string, decision: "approved" | "rejected") {
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/approvals/${id}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        note: notes[id]?.trim() || undefined,
        editedPayload: payloadEdits[id] || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) setErr({ id, text: json.error || "Decision failed." });
    else {
      setMsg(`Approval ${decision} and recorded in hash-chained audit ledger.`);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Approvals"
        description="Review outbound replies and security-held documents before anything goes out."
        actions={<Segmented label="Filter approvals" value={filter} onChange={setFilter} options={FILTERS} />}
      />

      {msg && <AlertBanner tone="success">{msg}</AlertBanner>}

      {loading ? (
        <PageSkeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title={filter === "pending" ? "Nothing is waiting on you" : "No decisions in this view"}
          description={
            filter === "pending"
              ? "Drafts and security holds appear here when they need a person to decide."
              : "Decisions are listed here once someone approves or rejects a request."
          }
        />
      ) : (
        <div className="space-y-5">
          {items.map((a) => {
            const isQuarantine = a.approval_type === "security_quarantine";
            const pending = a.status === "pending";
            return (
              <article
                key={a.id}
                aria-label={a.title}
                className={`panel overflow-hidden ${isQuarantine && pending ? "!border-rose-200" : ""}`}
              >
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0 flex-1 basis-[260px] flex items-start gap-2.5">
                      {isQuarantine && (
                        <ShieldAlert className="w-[18px] h-[18px] mt-0.5 text-rose-700 shrink-0" strokeWidth={1.8} />
                      )}
                      <h2 className="text-[16px] leading-[1.35] font-semibold tracking-[-0.02em] break-words min-w-0">
                        {a.title}
                      </h2>
                    </div>
                    <StatusBadge value={a.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted tabular-nums">
                    {a.case_id && (
                      <Link href={`/app/cases/${a.case_id}`} className="text-link font-mono-data text-[12px]">
                        {a.case_number}
                      </Link>
                    )}
                    {a.document_id && (
                      <Link href={`/app/documents/${a.document_id}`} className="text-link">
                        Inspect scan
                      </Link>
                    )}
                    <span>{formatDateTime(a.created_at)}</span>
                  </div>

                  {a.rationale && (
                    <p className="mt-4 text-[14px] leading-[1.6] text-ink-soft max-w-[720px]">{a.rationale}</p>
                  )}
                  {a.evidence_summary && (
                    <div
                      className={`mt-3 pl-3.5 border-l-2 text-[13px] leading-[1.6] text-ink-soft whitespace-pre-wrap break-words ${
                        isQuarantine ? "border-rose-300" : "border-steel"
                      }`}
                    >
                      {a.evidence_summary
                        .replace(/\[prompt_injection_override\]/g, "Suspicious instruction override:")
                        .replace(/\[auto_approval_bypass\]/g, "Attempted approval bypass:")
                        .replace(/\[exfiltration_attempt\]/g, "Suspicious data export command:")}
                    </div>
                  )}

                  {pending && !isQuarantine && (
                    <div className="mt-5">
                      <label htmlFor={`payload-${a.id}`} className="field-label">
                        Draft reply, editable before approving
                      </label>
                      <textarea
                        id={`payload-${a.id}`}
                        rows={7}
                        value={payloadEdits[a.id] ?? ""}
                        onChange={(e) =>
                          setPayloadEdits((prev) => ({
                            ...prev,
                            [a.id]: e.target.value,
                          }))
                        }
                        className="field w-full !text-[14px] !leading-[1.65] !p-4"
                      />
                    </div>
                  )}
                </div>

                {pending ? (
                  <div className="px-5 py-4 bg-surface border-t border-line space-y-3">
                    {isQuarantine && (
                      <p className="text-[13px] leading-[1.55] text-ink-soft">
                        Block and archive if this file is untrusted. Releasing it for normal review
                        needs an Admin or Owner.
                      </p>
                    )}
                    {err?.id === a.id && <AlertBanner tone="error">{err.text}</AlertBanner>}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={notes[a.id] ?? ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                        }
                        aria-label="Decision note"
                        placeholder={
                          isQuarantine
                            ? "Reason for blocking or releasing"
                            : "Decision note (required to reject)"
                        }
                        className="field flex-1 min-w-0 basis-[240px]"
                      />
                      {isQuarantine ? (
                        <>
                          <button
                            onClick={() => decide(a.id, "approved")}
                            className="btn btn-secondary max-sm:flex-1"
                          >
                            Release from quarantine
                          </button>
                          <button
                            onClick={() => decide(a.id, "rejected")}
                            className="btn btn-danger max-sm:flex-1"
                          >
                            Block and archive
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => decide(a.id, "rejected")}
                            className="btn btn-secondary max-sm:flex-1"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => decide(a.id, "approved")}
                            className="btn btn-primary max-sm:flex-1"
                          >
                            Approve draft
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="px-5 py-3.5 bg-surface border-t border-line text-[13px] leading-[1.55] text-muted break-words">
                    Decided by <span className="font-medium text-ink">{a.decided_by}</span>,{" "}
                    {formatDateTime(a.decided_at)}
                    {a.decision_note && <span className="block text-ink-soft">“{a.decision_note}”</span>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
