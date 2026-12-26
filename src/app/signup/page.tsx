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
    <div className="min-h-screen bg-zinc-50 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex justify-center">
          <Link href="/">
            <CarrowLogo size={28} />
          </Link>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-zinc-950">
            Create your organisation
          </h1>
          <p className="mt-1 text-[13px] text-zinc-500">
            Isolated tenant workspace with default routing rules and audit chain.
          </p>

          <form onSubmit={onSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-[12px] font-medium text-zinc-700 mb-1">
                Organisation name
              </label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Northshore Property Ops"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-700 mb-1">
                Your name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-700 mb-1">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-700 mb-1">
                Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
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
              {loading ? "Creating workspace..." : "Create workspace"}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-[13px] text-zinc-600">
          Already have an account?{" "}
          <Link href="/login" className="text-zinc-950 font-medium underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
