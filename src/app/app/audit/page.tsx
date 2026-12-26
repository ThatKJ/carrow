"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, AlertTriangle, Download, RefreshCw } from "lucide-react";
import { formatDateTime } from "@/components/status-badge";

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
            Audit & Compliance Ledger
          </h1>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Append-only SHA-256 hash-chained event trail covering ingestion, corrections, TaskLinks, quarantine flags, and approvals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px] hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Verify chain
          </button>
          <a
            href="/api/audit/export?format=csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px] hover:bg-zinc-50"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
          <a
            href="/api/audit/export?format=json"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-950 text-white text-[12.5px] font-medium hover:bg-zinc-800"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </a>
        </div>
      </div>

      {chain && (
        <div
          className={`p-4 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
            chain.valid
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2.5 text-[13px]">
            {chain.valid ? (
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-700" />
            )}
            <span>
              {chain.valid
                ? `Hash chain intact — ${chain.checkedCount} event(s) verified from GENESIS.`
                : `INTEGRITY FAILURE detected at sequence #${chain.brokenAtSeq}.`}
            </span>
          </div>
          {chain.latestHash && (
            <span className="font-mono-data text-[11px] opacity-80">
              HEAD {chain.latestHash.slice(0, 20)}…
            </span>
          )}
        </div>
      )}

      <div className="rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2.5 px-3 font-medium">Seq</th>
              <th className="py-2.5 px-3 font-medium">Action</th>
              <th className="py-2.5 px-3 font-medium">Actor</th>
              <th className="py-2.5 px-3 font-medium">Entity</th>
              <th className="py-2.5 px-3 font-medium">Entry Hash</th>
              <th className="py-2.5 px-3 font-medium text-right">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-zinc-500">
                  Verifying chain…
                </td>
              </tr>
            ) : (
              events.map((e) => (
                <tr key={e.seq} className="hover:bg-zinc-50/70">
                  <td className="py-2.5 px-3 font-mono-data text-zinc-500">#{e.seq}</td>
                  <td className="py-2.5 px-3 font-mono-data font-medium text-zinc-900">
                    {e.action}
                  </td>
                  <td className="py-2.5 px-3 text-zinc-600 max-w-[200px] truncate">
                    {e.actor_label}
                  </td>
                  <td className="py-2.5 px-3 font-mono-data text-zinc-500">
                    {e.entity_type}:{e.entity_id.slice(0, 12)}
                  </td>
                  <td className="py-2.5 px-3 font-mono-data text-zinc-500">
                    {e.entry_hash.slice(0, 14)}…
                  </td>
                  <td className="py-2.5 px-3 text-right text-zinc-500 whitespace-nowrap">
                    {formatDateTime(e.created_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
