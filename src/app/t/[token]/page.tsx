"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Lock, UploadCloud, AlertCircle } from "lucide-react";
import { CarrowLogo } from "@/components/logo";
import { formatShortDate } from "@/components/status-badge";

interface PublicLinkData {
  organisationName: string;
  caseNumber: string;
  title: string;
  instructions: string | null;
  recipientName: string | null;
  requestedItems: string[];
  status: string;
  expiresAt: string;
}

export default function ExternalTaskLinkPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [data, setData] = useState<PublicLinkData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/public/task-links/${token}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Link unavailable.");
        } else {
          setData(json);
          if (json.status === "submitted") setSubmitted(true);
        }
      } catch {
        setError("Could not load this request link.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const form = new FormData();
      if (file) form.append("file", file);
      if (note.trim()) form.append("note", note.trim());

      const res = await fetch(`/api/public/task-links/${token}`, {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        setSubmitError(json.error || "Submission failed.");
        return;
      }
      setSubmitted(true);
    } catch {
      setSubmitError("Upload failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[520px]">
        <div className="flex items-center justify-between mb-5 px-1">
          <CarrowLogo size={22} />
          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 font-mono-data">
            <Lock className="w-3 h-3" /> Zero-login secure link
          </span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-zinc-500">
              Verifying secure link…
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <AlertCircle className="w-8 h-8 text-rose-600 mx-auto mb-3" />
              <h1 className="text-[17px] font-semibold text-zinc-950">
                Link unavailable
              </h1>
              <p className="mt-1.5 text-[13px] text-zinc-600">{error}</p>
            </div>
          ) : submitted ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto mb-3" />
              <h1 className="text-[18px] font-semibold text-zinc-950">
                Received — thank you
              </h1>
              <p className="mt-1.5 text-[13.5px] text-zinc-600">
                Your submission has been securely attached to case{" "}
                <span className="font-mono-data font-medium text-zinc-900">
                  {data?.caseNumber}
                </span>{" "}
                at {data?.organisationName}. You may close this page.
              </p>
            </div>
          ) : data ? (
            <>
              <div className="text-[11px] font-mono-data text-zinc-500">
                {data.organisationName} · {data.caseNumber} · Expires{" "}
                {formatShortDate(data.expiresAt)}
              </div>
              <h1 className="mt-1.5 text-[20px] font-semibold tracking-[-0.02em] text-zinc-950">
                {data.title}
              </h1>
              {data.instructions && (
                <p className="mt-2 text-[13.5px] leading-relaxed text-zinc-600">
                  {data.instructions}
                </p>
              )}

              <div className="mt-4 p-3.5 rounded-lg border border-zinc-200 bg-zinc-50">
                <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-2">
                  Requested items
                </div>
                <ul className="space-y-1.5 text-[13px] text-zinc-800">
                  {data.requestedItems.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-violet-600 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <form onSubmit={onSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-[12px] font-medium text-zinc-700 mb-1.5">
                    Attach document or photo (PDF, PNG, JPG, WEBP, TXT)
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-6 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 hover:bg-zinc-100/70 transition-colors cursor-pointer text-center">
                    <UploadCloud className="w-5 h-5 text-zinc-500" />
                    <span className="text-[13px] font-medium text-zinc-800">
                      {file ? file.name : "Tap to choose a file or take a photo"}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Max 20 MB · Validated & scanned on receipt
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.eml"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-zinc-700 mb-1.5">
                    Optional response note
                  </label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add any context, reference numbers, or clarification…"
                    className="w-full px-3 py-2 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                {submitError && (
                  <div className="p-2.5 rounded-md border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-md bg-zinc-950 text-white text-[13.5px] font-medium hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? "Uploading securely…" : "Submit securely"}
                </button>
              </form>
            </>
          ) : null}
        </div>

        <p className="mt-4 text-center text-[11px] text-zinc-400">
          Powered by Carrow TaskLink · No account required · Token expires automatically
        </p>
      </div>
    </div>
  );
}
