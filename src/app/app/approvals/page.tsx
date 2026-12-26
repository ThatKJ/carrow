"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, CheckCircle2, XCircle } from "lucide-react";
import { StatusBadge, formatDateTime } from "@/components/status-badge";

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
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [payloadEdits, setPayloadEdits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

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
    if (!res.ok) setErr(json.error || "Decision failed.");
    else {
      setMsg(`Approval ${decision} and recorded in hash-chained audit ledger.`);
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-stone-950">
            Approvals
          </h1>
          <p className="text-[13px] text-stone-500 mt-0.5">
            Review outbound replies and security-held documents before anything goes out.
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
        >
          <option value="pending">Pending only</option>
          <option value="all">All decisions</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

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

      {loading ? (
        <div className="py-12 text-center text-[13px] text-zinc-500">Loading approvals…</div>
      ) : items.length === 0 ? (
        <div className="p-10 rounded-lg border border-zinc-200 text-center text-[13px] text-zinc-500">
          No approval items in this view.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((a) => {
            const isQuarantine = a.approval_type === "security_quarantine";
            return (
              <div
                key={a.id}
                className={`rounded-lg border overflow-hidden ${
                  isQuarantine && a.status === "pending"
                    ? "border-rose-300 bg-rose-50/30"
                    : "border-zinc-200 bg-white"
                }`}
              >
                <div className="px-4 py-3 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70">
                  <div className="flex items-center gap-2 min-w-0">
                    {isQuarantine && (
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span className="font-semibold text-[13.5px] text-zinc-950 truncate">
                      {a.title}
                    </span>
                    <StatusBadge value={a.status} />
                  </div>
                  <div className="flex items-center gap-3 text-[11.5px] font-mono-data text-zinc-500">
                    {a.case_id && (
                      <Link
                        href={`/app/cases/${a.case_id}`}
                        className="text-blue-700 hover:underline"
                      >
                        {a.case_number}
                      </Link>
                    )}
                    {a.document_id && (
                      <Link
                        href={`/app/documents/${a.document_id}`}
                        className="text-blue-700 hover:underline"
                      >
                        Inspect scan
                      </Link>
                    )}
                    <span>{formatDateTime(a.created_at)}</span>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  {a.rationale && (
                    <div className="text-[12.5px] text-zinc-700">{a.rationale}</div>
                  )}
                  {a.evidence_summary && (
                    <div className="p-2.5 rounded-lg border border-stone-200 bg-stone-50 text-[12px] text-stone-700 whitespace-pre-wrap">
                      {a.evidence_summary
                        .replace(/\[prompt_injection_override\]/g, "• Suspicious instruction override:")
                        .replace(/\[auto_approval_bypass\]/g, "• Attempted approval bypass:")
                        .replace(/\[exfiltration_attempt\]/g, "• Suspicious data export command:")}
                    </div>
                  )}

                  {a.status === "pending" ? (
                    <>
                      {!isQuarantine && (
                        <div>
                          <label className="block text-[11px] font-medium uppercase tracking-wider text-stone-500 mb-1">
                            Draft reply (editable before approving)
                          </label>
                          <textarea
                            rows={4}
                            value={payloadEdits[a.id] ?? ""}
                            onChange={(e) =>
                              setPayloadEdits((prev) => ({
                                ...prev,
                                [a.id]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white text-[12.5px] leading-relaxed"
                          />
                        </div>
                      )}
                      {isQuarantine && (
                        <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-[12px] text-amber-950">
                          <strong>Security hold:</strong> Choose <strong>Block &amp; Archive</strong> if this file is untrusted, or <strong>Release from Quarantine</strong> (Admin/Owner only) to allow normal review.
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={notes[a.id] ?? ""}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))
                          }
                          placeholder={
                            isQuarantine
                              ? "Reason for blocking or releasing…"
                              : "Decision note (required to reject)…"
                          }
                          className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-[12.5px]"
                        />
                        {isQuarantine ? (
                          <>
                            <button
                              onClick={() => decide(a.id, "approved")}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-[12.5px] font-medium hover:bg-amber-100 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Release from Quarantine
                            </button>
                            <button
                              onClick={() => decide(a.id, "rejected")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-700 text-white text-[12.5px] font-medium hover:bg-rose-800 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Block &amp; Archive
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => decide(a.id, "rejected")}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 text-[12.5px] font-medium hover:bg-rose-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                            <button
                              onClick={() => decide(a.id, "approved")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#141413] text-white text-[12.5px] font-medium hover:bg-stone-800 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve Draft
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-[12px] text-zinc-500">
                      Decided by <strong>{a.decided_by}</strong> at{" "}
                      {formatDateTime(a.decided_at)}
                      {a.decision_note ? ` — "${a.decision_note}"` : ""}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
