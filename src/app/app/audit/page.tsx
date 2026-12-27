"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Download, RefreshCw, X } from "lucide-react";
import { formatDateTime } from "@/components/status-badge";
import { PageHeader } from "@/components/ui";

interface AuditEvent {
  seq: number;
  id: string;
  actor_label: string;
  action: string;
  entity_type: string;
  entity_id: string;
  payload_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

interface ChainState {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
  latestHash: string | null;
}

export default function AuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [chain, setChain] = useState<ChainState | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/audit");
    if (res.ok) {
      const json = await res.json();
      setEvents(json.events ?? []);
      setChain(json.chain);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit trail"
        description="Append-only, SHA-256 hash-chained record of ingestion, corrections, TaskLinks, quarantine flags, and approvals."
        actions={
          <>
            <a href="/api/audit/export?format=csv" className="btn btn-secondary">
              <Download className="w-3.5 h-3.5" /> CSV
            </a>
            <a href="/api/audit/export?format=json" className="btn btn-secondary">
              <Download className="w-3.5 h-3.5" /> JSON
            </a>
          </>
        }
      />

      {chain && (
        <section
          aria-live="polite"
          className="notch rounded-[20px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-5"
        >
          <div className="flex items-start gap-4 min-w-0 flex-1 basis-[280px]">
            <span
              className={`w-10 h-10 shrink-0 rounded-full grid place-items-center ${
                chain.valid ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {chain.valid ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-[18px] leading-[1.3] font-semibold tracking-[-0.025em]">
                {chain.valid
                  ? `Hash chain intact, ${chain.checkedCount} ${chain.checkedCount === 1 ? "event" : "events"} verified`
                  : `Integrity failure at event ${chain.brokenAtSeq}`}
              </h2>
              {chain.latestHash && (
                <div className="mt-1.5 font-mono-data text-[12px] leading-[1.6] text-white/60 break-all">
                  Latest {chain.latestHash}
                </div>
              )}
            </div>
          </div>
          <button onClick={load} disabled={loading} className="btn btn-inverse">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Verifying" : "Verify chain"}
          </button>
        </section>
      )}

      <div className="panel overflow-hidden">
        {loading && events.length === 0 ? (
          <p className="py-12 text-center text-[13.5px] text-muted">Verifying chain…</p>
        ) : events.length === 0 ? (
          <p className="py-12 text-center text-[13.5px] text-muted">No events recorded yet.</p>
        ) : (
          <>
            <table className="hidden md:table w-full text-left text-[13px]">
              <thead className="bg-surface border-b border-line">
                <tr>
                  <th className="th pl-5">Event</th>
                  <th className="th">Action</th>
                  <th className="th">Actor</th>
                  <th className="th hidden lg:table-cell">Record</th>
                  <th className="th">Hash</th>
                  <th className="th pr-5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map((e) => (
                  <tr key={e.seq} className="row-hover">
                    <td className="py-3 pl-5 pr-3 text-muted tabular-nums">{e.seq}</td>
                    <td className="py-3 px-3 font-mono-data text-[12.5px] text-ink">{e.action}</td>
                    <td className="py-3 px-3 text-ink-soft max-w-[200px] truncate" title={e.actor_label}>
                      {e.actor_label}
                    </td>
                    <td className="py-3 px-3 hidden lg:table-cell font-mono-data text-[12px] text-muted">
                      {e.entity_type}:{e.entity_id.slice(0, 12)}
                    </td>
                    <td className="py-3 px-3 font-mono-data text-[12px] text-muted" title={e.entry_hash}>
                      {e.entry_hash.slice(0, 12)}…
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right text-muted whitespace-nowrap tabular-nums">
                      {formatDateTime(e.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ol className="md:hidden divide-y divide-line">
              {events.map((e) => (
                <li key={e.seq} className="px-4 py-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-mono-data text-[13px] text-ink break-all">{e.action}</span>
                    <span className="shrink-0 text-[12px] text-muted tabular-nums">{e.seq}</span>
                  </div>
                  <div className="mt-1 text-[12.5px] text-muted truncate">{e.actor_label}</div>
                  <div className="mt-1 flex justify-between gap-3 text-[12px] text-muted tabular-nums">
                    <span className="font-mono-data">{e.entry_hash.slice(0, 12)}…</span>
                    <span>{formatDateTime(e.created_at)}</span>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}
