"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth-layout";
import { AlertBanner } from "@/components/ui";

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
    <AuthLayout
      title="Create your organisation"
      description="An isolated workspace with default routing rules and its own audit chain."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-link">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="org" className="field-label">Organisation name</label>
          <input
            id="org"
            type="text"
            autoComplete="organization"
            required
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder="Northshore Property Ops"
            className="field field-lg w-full"
          />
        </div>
        <div>
          <label htmlFor="name" className="field-label">Your name</label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            className="field field-lg w-full"
          />
        </div>
        <div>
          <label htmlFor="email" className="field-label">Work email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@company.com"
            className="field field-lg w-full"
          />
        </div>
        <div>
          <label htmlFor="password" className="field-label">Password, at least 8 characters</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="field field-lg w-full"
          />
        </div>
        {error && <AlertBanner tone="error">{error}</AlertBanner>}
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? "Creating workspace…" : "Create workspace"}
        </button>
      </form>
    </AuthLayout>
  );
}
