"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, AlertCircle } from "lucide-react";
import { StatusBadge, formatShortDate } from "@/components/status-badge";

interface CaseRow {
  id: string;
  case_number: string;
  title: string;
  status: string;
  priority: string;
  department: string;
  owner_name: string | null;
  sender_name: string | null;
  reference_number: string | null;
  deadline_at: string | null;
  document_count: number;
  pending_approvals: number;
  active_task_links: number;
  possible_duplicate_of_id: string | null;
}

const DEPARTMENTS = [
  "all",
  "Operations",
  "Claims",
  "Finance",
  "Legal",
  "Logistics",
  "Compliance",
  "People Ops",
];

export default function CasesPage() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [query, setQuery] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [dept, setDept] = useState("Operations");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "critical">("normal");
  const [refNum, setRefNum] = useState("");
  const [sender, setSender] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (deptFilter !== "all") params.set("department", deptFilter);
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/cases?${params.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setCases(json.cases ?? []);
    }
    setLoading(false);
  }, [statusFilter, deptFilter, query]);

  useEffect(() => {
    load();
  }, [load]);

  async function createCase(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const res = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        department: dept,
        priority,
        referenceNumber: refNum || undefined,
        senderName: sender || undefined,
      }),
    });
    setCreating(false);
    if (res.ok) {
      setShowCreate(false);
      setTitle("");
      setRefNum("");
      setSender("");
      await load();
    }
  }

  const now = Date.now();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
            Cases
          </h1>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Track linked correspondence, department ownership, SLAs, TaskLinks, and closure receipts.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[13px] font-medium hover:bg-zinc-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New case
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={createCase}
          className="p-4 rounded-lg border border-zinc-200 bg-zinc-50 grid md:grid-cols-12 gap-3"
        >
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Case title (e.g., Lease Amendment — Unit 402)"
            className="md:col-span-5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[13px]"
          />
          <input
            value={sender}
            onChange={(e) => setSender(e.target.value)}
            placeholder="Sender"
            className="md:col-span-2 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[13px]"
          />
          <input
            value={refNum}
            onChange={(e) => setRefNum(e.target.value)}
            placeholder="Ref #"
            className="md:col-span-2 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[13px] font-mono-data"
          />
          <select
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            className="md:col-span-2 px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
          >
            {DEPARTMENTS.filter((d) => d !== "all").map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(e) =>
              setPriority(e.target.value as "low" | "normal" | "high" | "critical")
            }
            className="md:col-span-1 px-2 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <div className="md:col-span-12 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-1.5 text-[12.5px] text-zinc-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[12.5px] font-medium cursor-pointer"
            >
              {creating ? "Creating…" : "Create case"}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-[340px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search case #, title, sender, ref…"
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-zinc-200 text-[13px]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
        >
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="in_review">In review</option>
          <option value="awaiting_external">Awaiting external</option>
          <option value="awaiting_approval">Awaiting approval</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
        >
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d === "all" ? "All departments" : d}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[11.5px] uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2.5 px-4 font-medium">Case</th>
              <th className="py-2.5 px-3 font-medium">Status</th>
              <th className="py-2.5 px-3 font-medium">Priority</th>
              <th className="py-2.5 px-3 font-medium">Dept / Owner</th>
              <th className="py-2.5 px-3 font-medium">Activity</th>
              <th className="py-2.5 px-4 font-medium text-right">SLA Deadline</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-zinc-500">
                  Loading cases…
                </td>
              </tr>
            ) : cases.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-zinc-500">
                  No cases found.
                </td>
              </tr>
            ) : (
              cases.map((c) => {
                const isOverdue =
                  c.deadline_at &&
                  new Date(c.deadline_at).getTime() < now &&
                  !["resolved", "closed"].includes(c.status);
                return (
                  <tr key={c.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-2.5 px-4">
                      <Link
                        href={`/app/cases/${c.id}`}
                        className="font-medium text-zinc-950 hover:text-blue-700"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono-data text-[11.5px] text-zinc-500">
                            {c.case_number}
                          </span>
                          {c.possible_duplicate_of_id && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-mono-data text-amber-800">
                              POSSIBLE DUP
                            </span>
                          )}
                        </div>
                        <div className="truncate max-w-[360px] mt-0.5">
                          {c.title}
                        </div>
                      </Link>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge value={c.status} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge value={c.priority} />
                    </td>
                    <td className="py-2.5 px-3 text-[12.5px] text-zinc-600">
                      <div>{c.department}</div>
                      <div className="text-[11px] text-zinc-400">
                        {c.owner_name || "Unassigned"}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[11.5px] font-mono-data text-zinc-500 space-x-2 whitespace-nowrap">
                      <span>{c.document_count} doc</span>
                      {c.active_task_links > 0 && (
                        <span className="text-violet-700">
                          {c.active_task_links} link
                        </span>
                      )}
                      {c.pending_approvals > 0 && (
                        <span className="text-amber-700">
                          {c.pending_approvals} apr
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right text-[12px] font-mono-data whitespace-nowrap ${
                        isOverdue ? "text-rose-700 font-medium" : "text-zinc-500"
                      }`}
                    >
                      {isOverdue && (
                        <AlertCircle className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                      )}
                      {formatShortDate(c.deadline_at)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
