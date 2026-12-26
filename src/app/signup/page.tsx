"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CarrowLogo } from "@/components/logo";

export default function SignupPage() {
  const router = useRouter();
  const [orgName, setOrgName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgName, name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create workspace.");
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

  return (
    <div className="min-h-screen bg-white text-[#030712] flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[680px] h-[300px] rounded-full bg-[radial-gradient(ellipse_at_top,rgba(143,176,210,0.16)_0%,rgba(255,255,255,0)_70%)]"
      />

      <div className="relative w-full max-w-[410px] animate-subtle">
        <div className="mb-7 flex justify-center">
          <Link href="/">
            <CarrowLogo size={26} />
          </Link>
        </div>

        <div className="bg-white border border-black/[0.08] rounded-[22px] p-7 shadow-[0_24px_64px_-28px_rgba(3,7,18,0.12)]">
          <div className="font-mono-data text-[10.5px] uppercase tracking-[0.08em] text-[#6B7280] mb-1.5">
            NEW TENANT WORKSPACE
          </div>
          <h1 className="font-display text-[24px] font-semibold text-[#030712]">
            Create your organisation
          </h1>
          <p className="mt-1 text-[13.5px] text-[#6B7280]">
            Isolated workspace with default routing rules and audit chain.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[12px] font-medium text-[#171C33] mb-1.5">
                Organisation name
              </label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Northshore Property Ops"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#8FB0D2]/40 focus:border-[#030712]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#171C33] mb-1.5">
                Your name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#8FB0D2]/40 focus:border-[#030712]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#171C33] mb-1.5">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#8FB0D2]/40 focus:border-[#030712]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#171C33] mb-1.5">
                Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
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
              {loading ? "Creating workspace..." : "Create workspace"}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-[13px] text-[#6B7280]">
          Already have an account?{" "}
          <Link href="/login" className="text-[#030712] font-medium underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
