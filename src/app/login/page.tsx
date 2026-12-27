"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth-layout";
import { AlertBanner } from "@/components/ui";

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
    <AuthLayout
      title="Sign in to Carrow"
      description="Open your correspondence execution workspace."
      footer={
        <>
          Need a new organisation?{" "}
          <Link href="/signup" className="text-link">
            Create workspace
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="email" className="field-label">Work email</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="field field-lg w-full"
          />
        </div>
        <div>
          <label htmlFor="password" className="field-label">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="field field-lg w-full"
          />
        </div>
        {error && <AlertBanner tone="error">{error}</AlertBanner>}
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="mt-6 rounded-[var(--radius-panel)] bg-steel-soft/70 border border-steel/40 p-4">
        <p className="text-[13px] leading-[1.55] text-ink-soft">
          Just looking? Sign in as Maya at Harborline Commercial Properties. Synthetic data only.
        </p>
        <button type="button" onClick={fillDemo} className="btn btn-secondary w-full mt-3">
          Use Harborline demo account
        </button>
      </div>
    </AuthLayout>
  );
}
