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
    <div className="min-h-screen bg-zinc-50 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex justify-center">
          <Link href="/">
            <CarrowLogo size={28} />
          </Link>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-zinc-950">
            Sign in to Carrow
          </h1>
          <p className="mt-1 text-[13px] text-zinc-500">
            Access your correspondence execution workspace.
          </p>

          <form onSubmit={onSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-[12px] font-medium text-zinc-700 mb-1">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-md border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 rounded-md bg-zinc-950 text-white text-[13px] font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-zinc-100">
            <button
              type="button"
              onClick={fillDemo}
              className="w-full py-2 rounded-md border border-stone-200 bg-stone-50 text-[12.5px] font-medium text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              Use Harborline Property demo account
            </button>
            <p className="mt-2 text-[11px] text-stone-400 text-center font-mono-data">
              maya@harborline-demo.local · synthetic data only
            </p>
          </div>
        </div>

        <p className="mt-4 text-center text-[13px] text-zinc-600">
          Need a new organisation?{" "}
          <Link href="/signup" className="text-zinc-950 font-medium underline underline-offset-4">
            Create workspace
          </Link>
        </p>
      </div>
    </div>
  );
}
