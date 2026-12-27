"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  type LucideIcon,
} from "lucide-react";
import { humanizeLabel } from "./status-badge";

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

interface Item {
  id: string;
  href: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  prefix?: string;
}

const EMPTY: SearchResult = { cases: [], documents: [] };

const QUICK_ACTIONS: Item[] = [
  { id: "go-inbox", label: "Upload incoming mail or PDFs", href: "/app/inbox", hint: "Inbox", icon: Inbox },
  { id: "go-approvals", label: "Review pending approvals", href: "/app/approvals", hint: "Approvals", icon: ShieldCheck },
  { id: "go-cases", label: "Browse all cases", href: "/app/cases", hint: "Cases", icon: Briefcase },
  { id: "go-reports", label: "View ROI & team bottlenecks", href: "/app/analytics", hint: "Reports", icon: BarChart3 },
  { id: "go-audit", label: "Audit & proof history", href: "/app/audit", hint: "Audit trail", icon: FileSearch },
  { id: "go-settings", label: "Workflow packs, team & settings", href: "/app/settings", hint: "Settings", icon: Settings },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult>(EMPTY);
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!q.trim()) {
      setResults(EMPTY);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => (r.ok ? r.json() : EMPTY))
        .then((r) => {
          if (!stale) setResults(r);
        })
        .catch(() => {});
    }, 140);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [q, open]);

  // Hold the page still while open, and hand focus back on close
  useEffect(() => {
    if (!open) return;
    restoreFocus.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      restoreFocus.current?.focus?.();
    };
  }, [open]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    return [
      {
        title: "Cases",
        items: results.cases.map<Item>((c) => ({
          id: c.id,
          href: `/app/cases/${c.id}`,
          label: c.title,
          hint: c.department,
          icon: Briefcase,
          prefix: c.case_number,
        })),
      },
      {
        title: "Documents",
        items: results.documents.map<Item>((d) => ({
          id: d.id,
          href: `/app/documents/${d.id}`,
          label: d.filename,
          hint: humanizeLabel(d.status),
          icon: FileText,
        })),
      },
      {
        title: "Go to",
        items: QUICK_ACTIONS.filter(
          (a) => !term || `${a.label} ${a.hint}`.toLowerCase().includes(term)
        ),
      },
    ].filter((g) => g.items.length > 0);
  }, [q, results]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const active = Math.min(cursor, Math.max(0, flat.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  function close() {
    setQ("");
    setCursor(0);
    onClose();
  }

  function go(href: string) {
    close();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (flat.length === 0) return;
      setCursor((active + (e.key === "ArrowDown" ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === "Enter" && flat[active]) {
      e.preventDefault();
      go(flat[active].href);
    } else if (e.key === "Tab") {
      // The input is the only focusable control; keep focus inside the dialog
      e.preventDefault();
    }
  }

  let index = -1;
  return (
    <div
      className="fixed inset-0 z-50 bg-ink/35 backdrop-blur-[3px] flex items-start justify-center pt-3 sm:pt-[13vh] px-3 sm:px-4 animate-fade"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-[620px] rounded-[20px] border border-black/[0.09] bg-white shadow-frame overflow-hidden animate-subtle"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3.5 h-[60px] px-5 border-b border-line">
          <Search className="w-[18px] h-[18px] text-muted shrink-0" strokeWidth={1.8} />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={flat[active] ? `palette-${flat[active].id}` : undefined}
            aria-label="Search cases, documents, or views"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            placeholder="Search cases, documents, or senders"
            className="flex-1 min-w-0 h-full bg-transparent text-[16px] tracking-[-0.012em] outline-none focus-visible:outline-none"
          />
          <button onClick={close} tabIndex={-1} className="btn btn-ghost btn-sm px-2 font-mono-data" aria-label="Close command palette">
            esc
          </button>
        </div>

        <div
          ref={listRef}
          id="palette-list"
          role="listbox"
          aria-label="Results"
          className="max-h-[min(420px,60vh)] overflow-y-auto p-2"
        >
          {flat.length === 0 && (
            <div className="px-4 py-10 text-center text-[14px] text-muted">
              Nothing matches “{q.trim()}”. Try a case number, sender, or filename.
            </div>
          )}
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title} className="pb-1.5 last:pb-0">
              <div className="px-3 pt-2 pb-1.5 text-[12px] font-medium text-muted">{g.title}</div>
              {g.items.map((item) => {
                index += 1;
                const i = index;
                const Icon = item.icon;
                const on = i === active;
                return (
                  <div
                    key={item.id}
                    id={`palette-${item.id}`}
                    role="option"
                    aria-selected={on}
                    data-index={i}
                    onMouseMove={() => i !== active && setCursor(i)}
                    onClick={() => go(item.href)}
                    className={`flex items-center gap-3 h-11 px-3 rounded-xl cursor-pointer text-[14px] ${
                      on ? "bg-steel-soft text-ink" : "text-ink-soft"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${on ? "text-ink" : "text-muted"}`} strokeWidth={1.7} />
                    {item.prefix && (
                      <span className="font-mono-data text-[12px] text-muted shrink-0">{item.prefix}</span>
                    )}
                    <span className="truncate flex-1">{item.label}</span>
                    <span className="text-[12.5px] text-muted shrink-0">{item.hint}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="hidden sm:flex items-center gap-5 h-10 px-5 border-t border-line bg-surface text-[12px] text-muted">
          <span><kbd className="font-mono-data text-ink-soft">↑↓</kbd> move</span>
          <span><kbd className="font-mono-data text-ink-soft">↵</kbd> open</span>
          <span className="ml-auto"><kbd className="font-mono-data text-ink-soft">⌘K</kbd> toggle</span>
        </div>
      </div>
    </div>
  );
}
