"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { StatusBadge, PriorityLabel, dueLabel, formatShortDate } from "@/components/status-badge";
import { PageHeader, PageSkeleton, EmptyState } from "@/components/ui";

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
  // Honours links such as Today's "Waiting on senders" (?status=awaiting_external)
  const [statusFilter, setStatusFilter] = useState(useSearchParams().get("status") ?? "all");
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

  function activity(c: CaseRow) {
    const parts = [`${c.document_count} ${c.document_count === 1 ? "document" : "documents"}`];
    if (c.active_task_links > 0)
      parts.push(`${c.active_task_links} ${c.active_task_links === 1 ? "link" : "links"} out`);
    if (c.pending_approvals > 0)
      parts.push(`${c.pending_approvals} ${c.pending_approvals === 1 ? "approval" : "approvals"}`);
    return parts.join(", ");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cases"
        description="Track linked correspondence, department ownership, SLAs, TaskLinks, and closure receipts."
        actions={
          <button
            onClick={() => setShowCreate((v) => !v)}
            aria-expanded={showCreate}
            className="btn btn-primary"
          >
            <Plus
              className={`w-4 h-4 transition-transform duration-300 ease-spring ${showCreate ? "rotate-45" : ""}`}
            />{" "}
            New case
          </button>
        }
      />

      {showCreate && (
        <form onSubmit={createCase} className="panel p-5 animate-subtle">
          <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-4">
            <div className="sm:col-span-2 lg:col-span-5">
              <label htmlFor="nc-title" className="field-label">Title</label>
              <input
                id="nc-title"
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Lease Amendment — Unit 402"
                className="field w-full"
              />
            </div>
            <div className="lg:col-span-4">
              <label htmlFor="nc-sender" className="field-label">Sender</label>
              <input
                id="nc-sender"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                className="field w-full"
              />
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="nc-ref" className="field-label">Reference number</label>
              <input
                id="nc-ref"
                value={refNum}
                onChange={(e) => setRefNum(e.target.value)}
                className="field w-full font-mono-data"
              />
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="nc-dept" className="field-label">Department</label>
              <select id="nc-dept" value={dept} onChange={(e) => setDept(e.target.value)} className="field w-full">
                {DEPARTMENTS.filter((d) => d !== "all").map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="nc-priority" className="field-label">Priority</label>
              <select
                id="nc-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as "low" | "normal" | "high" | "critical")}
                className="field w-full"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-6 flex items-end justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={creating} className="btn btn-primary">
                {creating ? "Creating…" : "Create case"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
        <div className="relative col-span-2 sm:w-[320px]">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.7} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search cases"
            placeholder="Search case #, title, sender, ref"
            className="field w-full pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="field"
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
          aria-label="Filter by department"
          className="field"
        >
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d === "all" ? "All departments" : d}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <PageSkeleton rows={6} />
      ) : cases.length === 0 ? (
        <EmptyState
          title="No cases found"
          description="Try clearing your filters, or upload mail in the Inbox to open a case automatically."
        />
      ) : (
        <>
          {/* Mobile */}
          <div className="md:hidden panel overflow-hidden divide-y divide-line">
            {cases.map((c) => {
              const due = dueLabel(c.deadline_at, c.status);
              return (
                <Link key={c.id} href={`/app/cases/${c.id}`} className="block px-4 py-4 active:bg-surface">
                  <div className="flex items-center justify-between gap-3 text-[12px] text-muted">
                    <span className="font-mono-data">{c.case_number}</span>
                    <span className={`tabular-nums ${due.overdue ? "text-rose-700 font-medium" : ""}`}>
                      {due.text}
                    </span>
                  </div>
                  <div className="mt-1 text-[15px] font-medium leading-[1.35] tracking-[-0.012em] break-words">
                    {c.title}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12.5px] text-muted">
                    <StatusBadge value={c.status} />
                    <PriorityLabel value={c.priority} />
                    <span>{c.department}</span>
                    {c.possible_duplicate_of_id && (
                      <span className="text-amber-800 font-medium">Possible duplicate</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop */}
          <div className="hidden md:block panel overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line">
                <tr>
                  <th className="th pl-5">Case</th>
                  <th className="th">Status</th>
                  <th className="th">Priority</th>
                  <th className="th">Department</th>
                  <th className="th hidden xl:table-cell">Activity</th>
                  <th className="th pr-5 !text-right">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {cases.map((c) => {
                  const due = dueLabel(c.deadline_at, c.status);
                  return (
                    <tr key={c.id} className="row-hover">
                      <td className="py-3.5 pl-5 pr-3 max-w-0 w-[42%]">
                        <Link
                          href={`/app/cases/${c.id}`}
                          className="block truncate text-[14px] font-medium tracking-[-0.01em] hover:underline underline-offset-4 decoration-line-strong"
                        >
                          {c.title}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2.5 text-[12px] text-muted">
                          <span className="font-mono-data">{c.case_number}</span>
                          {c.possible_duplicate_of_id && (
                            <span className="text-amber-800 font-medium">Possible duplicate</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge value={c.status} />
                      </td>
                      <td className="py-3.5 px-3">
                        <PriorityLabel value={c.priority} />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-ink-soft">{c.department}</div>
                        <div className="mt-0.5 text-[12px] text-muted whitespace-nowrap" title={c.owner_name ?? undefined}>
                          {c.owner_name?.replace(/\s*\(.*\)$/, "") || "Unassigned"}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-muted whitespace-nowrap hidden xl:table-cell">
                        {activity(c)}
                      </td>
                      <td
                        className="py-3.5 pl-3 pr-5 text-right tabular-nums whitespace-nowrap"
                        title={formatShortDate(c.deadline_at)}
                      >
                        <span className={due.overdue ? "text-rose-700 font-medium" : "text-muted"}>
                          {due.text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
