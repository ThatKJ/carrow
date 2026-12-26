"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Briefcase,
  FileText,
  Inbox,
  ShieldCheck,
  BarChart3,
  Settings,
  FileSearch,
  X,
} from "lucide-react";

interface SearchResult {
  cases: Array<{
    id: string;
    case_number: string;
    title: string;
    status: string;
    department: string;
  }>;
  documents: Array<{
    id: string;
    filename: string;
    status: string;
    intent: string | null;
  }>;
}

const QUICK_ACTIONS = [
  { label: "Upload Correspondence", href: "/app/inbox", hint: "Inbox", icon: Inbox },
  { label: "Review Pending Approvals", href: "/app/approvals", hint: "Approvals", icon: ShieldCheck },
  { label: "View All Cases", href: "/app/cases", hint: "Cases", icon: Briefcase },
  { label: "ROI & Operational Analytics", href: "/app/analytics", hint: "Analytics", icon: BarChart3 },
  { label: "Verify Hash-Chained Audit Ledger", href: "/app/audit", hint: "Audit", icon: FileSearch },
  { label: "Workflow Packs, API Keys & Settings", href: "/app/settings", hint: "Settings", icon: Settings },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult>({ cases: [], documents: [] });

  useEffect(() => {
    if (!open) return;
    if (!q.trim()) {
      setResults({ cases: [], documents: [] });
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => (r.ok ? r.json() : { cases: [], documents: [] }))
        .then(setResults)
        .catch(() => {});
    }, 140);
    return () => clearTimeout(timer);
  }, [q, open]);

  if (!open) return null;

  function go(href: string) {
    onClose();
    setQ("");
    router.push(href);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[1px] flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-[560px] rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-zinc-200">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
            placeholder="Search cases (CRW-...), documents, senders, or jump to a view…"
            className="flex-1 text-[13.5px] text-zinc-950 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded text-zinc-400 hover:text-zinc-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-2">
          {results.cases.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                Matching Cases
              </div>
              {results.cases.map((c) => (
                <button
                  key={c.id}
                  onClick={() => go(`/app/cases/${c.id}`)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left hover:bg-zinc-100 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Briefcase className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span className="font-mono-data text-[11.5px] text-zinc-500">
                      {c.case_number}
                    </span>
                    <span className="text-[13px] text-zinc-900 truncate">{c.title}</span>
                  </div>
                  <span className="text-[11px] text-zinc-400 shrink-0">{c.department}</span>
                </button>
              ))}
            </div>
          )}

          {results.documents.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                Matching Documents
              </div>
              {results.documents.map((d) => (
                <button
                  key={d.id}
                  onClick={() => go(`/app/documents/${d.id}`)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left hover:bg-zinc-100 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span className="text-[13px] text-zinc-900 truncate">{d.filename}</span>
                  </div>
                  <span className="text-[11px] font-mono-data text-zinc-400 shrink-0">
                    {d.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div>
            <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
              Quick Navigation
            </div>
            {QUICK_ACTIONS.filter(
              (a) => !q.trim() || a.label.toLowerCase().includes(q.trim().toLowerCase())
            ).map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.href}
                  onClick={() => go(a.href)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left hover:bg-zinc-100 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 text-zinc-500" />
                    <span className="text-[13px] text-zinc-800">{a.label}</span>
                  </div>
                  <span className="text-[11px] text-zinc-400">{a.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-3.5 py-2 border-t border-zinc-100 bg-zinc-50 text-[11px] text-zinc-500 flex items-center justify-between">
          <span>Press Esc to close</span>
          <span className="font-mono-data">Tenant-isolated search</span>
        </div>
      </div>
    </div>
  );
}
