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
import type { SessionUser } from "@/lib/types";

const PRIMARY_NAV = [
  { href: "/app", label: "Today", icon: LayoutGrid, exact: true },
  { href: "/app/inbox", label: "Inbox", icon: Inbox },
  { href: "/app/cases", label: "Cases", icon: Briefcase },
  { href: "/app/approvals", label: "Approvals", icon: ShieldCheck },
];

const WORKSPACE_NAV = [
  { href: "/app/analytics", label: "Reports", icon: BarChart3 },
  { href: "/app/audit", label: "Audit Trail", icon: FileSearch },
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

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <>
      <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200/80">
        <Link href="/app" className="focus:outline-none" onClick={() => setMobileNavOpen(false)}>
          <CarrowLogo size={22} />
        </Link>
        <button
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden p-1 rounded text-zinc-500"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pt-3 pb-2 space-y-2">
        <div className="px-2.5 py-2 rounded-lg border border-stone-200 bg-stone-50/70">
          <div className="text-[12.5px] font-medium text-stone-900 leading-snug line-clamp-2" title={user.orgName}>
            {user.orgName}
          </div>
          <div className="text-[11px] text-stone-500 capitalize mt-0.5">
            {user.role}
          </div>
        </div>

        <button
          onClick={() => setPaletteOpen(true)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-[12px] text-stone-500 hover:border-stone-300 hover:text-stone-900 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5" /> Search…
          </span>
          <kbd className="font-mono-data text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-500">
            ⌘K
          </kbd>
        </button>
      </div>

      <nav className="flex-1 px-2.5 py-2 space-y-4 overflow-y-auto" aria-label="Workspace">
        <div className="space-y-0.5">
          {PRIMARY_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                  active
                    ? "bg-[#141413] text-white font-medium"
                    : "text-stone-600 hover:text-stone-950 hover:bg-stone-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="space-y-0.5 pt-2 border-t border-stone-100">
          <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-stone-400">
            Workspace
          </div>
          {WORKSPACE_NAV.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors ${
                  active
                    ? "bg-stone-200/80 text-stone-950 font-medium"
                    : "text-stone-500 hover:text-stone-950 hover:bg-stone-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="p-3 border-t border-zinc-200/80">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-zinc-900 truncate">
              {user.name}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">
              {user.email}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-950 hover:bg-zinc-200/70 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#FAFAF9] text-[#141413]">
      {/* Mobile Header */}
      <header className="md:hidden h-13 px-4 border-b border-stone-200 flex items-center justify-between bg-white sticky top-0 z-30">
        <button
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation"
          className="p-1.5 rounded-md border border-stone-200 text-stone-700"
        >
          <Menu className="w-4 h-4" />
        </button>
        <CarrowLogo size={20} />
        <button
          onClick={() => setPaletteOpen(true)}
          aria-label="Open search"
          className="p-1.5 rounded-md border border-stone-200 text-stone-700"
        >
          <Search className="w-4 h-4" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-stone-950/35 flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-[260px] bg-white h-full flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-[244px] shrink-0 border-r border-stone-200 bg-white flex-col sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      <main className="flex-1 min-w-0 bg-[#FAFAF9]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-7 py-6 animate-subtle">
          {children}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
