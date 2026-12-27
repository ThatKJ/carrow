"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Inbox,
  Briefcase,
  ShieldCheck,
  BarChart3,
  FileSearch,
  Settings,
  LogOut,
  Search,
  Menu,
  X,
} from "lucide-react";
import { CarrowLogo } from "./logo";
import { CommandPalette } from "./command-palette";
import { humanizeLabel } from "./status-badge";
import type { SessionUser } from "@/lib/types";

const PRIMARY_NAV = [
  { href: "/app", label: "Today", icon: LayoutGrid, exact: true },
  { href: "/app/inbox", label: "Inbox", icon: Inbox },
  { href: "/app/cases", label: "Cases", icon: Briefcase },
  { href: "/app/approvals", label: "Approvals", icon: ShieldCheck },
];

const WORKSPACE_NAV = [
  { href: "/app/analytics", label: "Reports", icon: BarChart3 },
  { href: "/app/audit", label: "Audit trail", icon: FileSearch },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onEsc);
      document.body.style.overflow = "";
    };
  }, [mobileNavOpen]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navLink = (item: (typeof PRIMARY_NAV)[number] | (typeof WORKSPACE_NAV)[number]) => {
    const exact = "exact" in item && item.exact;
    const active = exact ? pathname === item.href : pathname.startsWith(item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileNavOpen(false)}
        aria-current={active ? "page" : undefined}
        className={`group flex items-center gap-3 h-9 px-3 rounded-[10px] text-[13.5px] tracking-[-0.008em] border transition-colors ${
          active
            ? "bg-white border-line text-ink font-medium shadow-panel"
            : "border-transparent text-muted hover:text-ink hover:bg-black/[0.03]"
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 transition-colors ${active ? "text-ink" : "text-muted group-hover:text-ink"}`}
          strokeWidth={active ? 2 : 1.7}
        />
        {item.label}
      </Link>
    );
  };

  const sidebarContent = (
    <>
      <div className="h-[60px] pl-5 pr-3 flex items-center justify-between shrink-0">
        <Link href="/app" className="rounded-md" aria-label="Carrow, Today" onClick={() => setMobileNavOpen(false)}>
          <CarrowLogo size={22} />
        </Link>
        <button
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden btn btn-ghost btn-icon"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pb-3">
        <button
          onClick={() => {
            setMobileNavOpen(false);
            setPaletteOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 h-9 pl-3 pr-2 rounded-[10px] border border-line bg-white text-[13px] text-muted hover:border-line-strong hover:text-ink transition-colors"
        >
          <span className="inline-flex items-center gap-3">
            <Search className="w-4 h-4" strokeWidth={1.7} /> Search
          </span>
          <kbd className="font-mono-data text-[11px] px-1.5 h-5 grid place-items-center rounded-md bg-surface border border-line">
            ⌘K
          </kbd>
        </button>
      </div>

      <nav className="flex-1 px-3 py-1 overflow-y-auto" aria-label="Workspace">
        <div className="space-y-0.5">{PRIMARY_NAV.map(navLink)}</div>
        <div className="mt-4 pt-4 border-t border-line space-y-0.5">
          {WORKSPACE_NAV.map(navLink)}
        </div>
      </nav>

      <div className="m-3 p-3 rounded-xl border border-line bg-white shrink-0">
        <div className="text-[12.5px] font-medium leading-snug line-clamp-2" title={user.orgName}>
          {user.orgName}
        </div>
        <div className="mt-2.5 pt-2.5 border-t border-line flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12.5px] truncate" title={user.name}>
              {user.name.replace(/\s*\(.*\)$/, "")}
            </div>
            <div className="text-[11.5px] text-muted truncate" title={user.email}>
              {humanizeLabel(user.role)}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="btn btn-ghost btn-icon w-8 h-8 shrink-0"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.7} />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-white text-ink">
      <header className="md:hidden h-14 px-3 border-b border-line flex items-center justify-between bg-white/90 backdrop-blur-lg sticky top-0 z-30">
        <button
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation"
          className="btn btn-ghost btn-icon w-10 h-10 text-ink"
        >
          <Menu className="w-[18px] h-[18px]" />
        </button>
        <CarrowLogo size={21} />
        <button
          onClick={() => setPaletteOpen(true)}
          aria-label="Open search"
          className="btn btn-ghost btn-icon w-10 h-10 text-ink"
        >
          <Search className="w-[18px] h-[18px]" />
        </button>
      </header>

      {mobileNavOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-ink/40 animate-fade"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="w-[284px] max-w-[84vw] bg-surface h-full flex flex-col shadow-float animate-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <aside className="hidden md:flex w-[248px] shrink-0 border-r border-line bg-surface flex-col sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      <main className="flex-1 min-w-0">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 lg:px-10 pt-7 sm:pt-9 pb-20">
          {children}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
