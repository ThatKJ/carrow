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
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E5E7EB]">
        <Link href="/app" className="focus:outline-none" onClick={() => setMobileNavOpen(false)}>
          <CarrowLogo size={22} />
        </Link>
        <button
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden p-1 rounded text-[#6B7280]"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pt-3 pb-2 space-y-2">
        <div className="px-3 py-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]">
          <div
            className="text-[12.5px] font-medium text-[#030712] leading-snug line-clamp-2"
            title={user.orgName}
          >
            {user.orgName}
          </div>
          <div className="font-mono-data text-[10.5px] text-[#6B7280] uppercase tracking-wider mt-0.5">
            {user.role}
          </div>
        </div>

        <button
          onClick={() => setPaletteOpen(true)}
          className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-full border border-[#E5E7EB] bg-white text-[12px] text-[#6B7280] hover:border-[#030712]/30 hover:text-[#030712] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5" /> Search…
          </span>
          <kbd className="font-mono-data text-[10px] px-1.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E5E7EB] text-[#6B7280]">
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
                className={`flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] transition-colors ${
                  active
                    ? "bg-[#000000] text-white font-medium"
                    : "text-[#171C33]/75 hover:text-[#030712] hover:bg-[#F8FAFC]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="space-y-0.5 pt-3 border-t border-[#E5E7EB]">
          <div className="px-3 pb-1 font-mono-data text-[10px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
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
                className={`flex items-center gap-2.5 px-3 py-1.5 rounded-full text-[12.5px] transition-colors ${
                  active
                    ? "bg-[#EBF3FA] text-[#030712] font-medium"
                    : "text-[#6B7280] hover:text-[#030712] hover:bg-[#F8FAFC]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="p-3 border-t border-[#E5E7EB]">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-[#030712] truncate">
              {user.name}
            </div>
            <div className="text-[11px] text-[#6B7280] truncate">
              {user.email}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-full text-[#6B7280] hover:text-[#030712] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F8FAFC]/50 text-[#030712]">
      {/* Mobile Header */}
      <header className="md:hidden h-13 px-4 border-b border-[#E5E7EB] flex items-center justify-between bg-white/90 backdrop-blur sticky top-0 z-30">
        <button
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation"
          className="p-1.5 rounded-full border border-[#E5E7EB] text-[#171C33]"
        >
          <Menu className="w-4 h-4" />
        </button>
        <CarrowLogo size={20} />
        <button
          onClick={() => setPaletteOpen(true)}
          aria-label="Open search"
          className="p-1.5 rounded-full border border-[#E5E7EB] text-[#171C33]"
        >
          <Search className="w-4 h-4" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-[#030712]/35 backdrop-blur-[2px] flex"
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
      <aside className="hidden md:flex w-[244px] shrink-0 border-r border-[#E5E7EB] bg-white flex-col sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      <main className="flex-1 min-w-0 bg-[#F8FAFC]/40">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-7 py-6 animate-subtle">
          {children}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
