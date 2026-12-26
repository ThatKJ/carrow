"use client";

import React from "react";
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
} from "lucide-react";
import { CarrowLogo } from "./logo";
import type { SessionUser } from "@/lib/types";

const NAV = [
  { href: "/app", label: "Command Centre", icon: LayoutGrid, exact: true },
  { href: "/app/inbox", label: "Document Inbox", icon: Inbox },
  { href: "/app/cases", label: "Cases", icon: Briefcase },
  { href: "/app/approvals", label: "Approval Centre", icon: ShieldCheck },
  { href: "/app/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/app/audit", label: "Audit Ledger", icon: FileSearch },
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

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-white text-zinc-950">
      <aside className="w-[236px] shrink-0 border-r border-zinc-200 bg-zinc-50/70 flex flex-col sticky top-0 h-screen">
        <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200/80">
          <Link href="/app" className="focus:outline-none">
            <CarrowLogo size={22} />
          </Link>
        </div>

        <div className="px-3 pt-3 pb-2">
          <div className="px-2.5 py-2 rounded-md border border-zinc-200 bg-white">
            <div className="text-[12px] font-medium text-zinc-900 truncate">
              {user.orgName}
            </div>
            <div className="text-[11px] text-zinc-500 font-mono-data truncate">
              {user.role.toUpperCase()} · Local Engine
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2.5 py-2 space-y-0.5 overflow-y-auto" aria-label="Workspace">
          {NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors ${
                  active
                    ? "bg-zinc-900 text-white font-medium"
                    : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-200/60"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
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
      </aside>

      <main className="flex-1 min-w-0 bg-white">
        <div className="max-w-[1360px] mx-auto px-6 py-6 animate-subtle">
          {children}
        </div>
      </main>
    </div>
  );
}
