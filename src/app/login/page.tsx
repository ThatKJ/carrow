"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CarrowLogo } from "@/components/logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      router.push("/app");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo() {
    setEmail("maya@harborline-demo.local");
    setPassword("CarrowProp!2026");
  }

  return (
    <div className="min-h-screen bg-white text-[#030712] flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[680px] h-[300px] rounded-full bg-[radial-gradient(ellipse_at_top,rgba(143,176,210,0.16)_0%,rgba(255,255,255,0)_70%)]"
      />

      <div className="relative w-full max-w-[390px] animate-subtle">
        <div className="mb-7 flex justify-center">
          <Link href="/">
            <CarrowLogo size={26} />
          </Link>
        </div>

        <div className="bg-white border border-black/[0.08] rounded-[22px] p-7 shadow-[0_24px_64px_-28px_rgba(3,7,18,0.12)]">
          <div className="font-mono-data text-[10.5px] uppercase tracking-[0.08em] text-[#6B7280] mb-1.5">
            WORKSPACE ACCESS
          </div>
          <h1 className="font-display text-[24px] font-semibold text-[#030712]">
            Sign in to Carrow
          </h1>
          <p className="mt-1 text-[13.5px] text-[#6B7280]">
            Open your correspondence execution workspace.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[12px] font-medium text-[#171C33] mb-1.5">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#8FB0D2]/40 focus:border-[#030712]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#171C33] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#8FB0D2]/40 focus:border-[#030712]"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-full bg-[#000000] text-white text-[13.5px] font-medium hover:bg-[#171C33] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={fillDemo}
              className="w-full py-2.5 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] text-[12.5px] font-medium text-[#171C33] hover:bg-[#EBF3FA]/60 transition-colors cursor-pointer"
            >
              Use Harborline Property demo account
            </button>
            <p className="mt-2.5 text-[11px] text-[#6B7280] text-center font-mono-data">
              maya@harborline-demo.local · synthetic data only
            </p>
          </div>
        </div>

        <p className="mt-5 text-center text-[13px] text-[#6B7280]">
          Need a new organisation?{" "}
          <Link href="/signup" className="text-[#030712] font-medium underline underline-offset-4">
            Create workspace
          </Link>
        </p>
      </div>
    </div>
  );
}
