"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Check, FileCheck2, Lock, UploadCloud } from "lucide-react";
import { CarrowLogo } from "@/components/logo";
import { formatShortDate } from "@/components/status-badge";
import { AlertBanner } from "@/components/ui";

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
  const [retryable, setRetryable] = useState(false);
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
        setRetryable(true);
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
    <div className="min-h-dvh bg-white sm:bg-surface flex flex-col items-center px-5 sm:px-6 py-6 sm:py-12">
      <div className="w-full max-w-[540px]">
        <header className="flex items-center justify-between gap-4">
          <CarrowLogo size={24} />
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <Lock className="w-3.5 h-3.5" /> No account needed
          </span>
        </header>

        <main className="mt-8 sm:mt-7 sm:bg-white sm:border sm:border-line sm:rounded-[var(--radius-frame)] sm:shadow-float sm:p-9">
          {loading ? (
            <p className="py-16 text-center text-[14px] text-muted" role="status">
              Verifying secure request link…
            </p>
          ) : error ? (
            <div className="py-10 text-center">
              <h1 className="font-display text-[28px] leading-[1.1] font-semibold">Link unavailable</h1>
              <p className="mt-3 text-[15px] leading-[1.6] text-muted">{error}</p>
              {retryable ? (
                <button onClick={() => window.location.reload()} className="btn btn-primary mt-6">
                  Try again
                </button>
              ) : (
                <p className="mt-1 text-[15px] leading-[1.6] text-muted">
                  Ask the person who sent it for a new link.
                </p>
              )}
            </div>
          ) : submitted ? (
            <div className="py-10 text-center animate-subtle" role="status">
              <span className="mx-auto w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 grid place-items-center">
                <Check className="w-6 h-6 text-emerald-700" strokeWidth={2.2} />
              </span>
              <h1 className="font-display mt-6 text-[30px] leading-[1.1] font-semibold">
                Received, thank you
              </h1>
              <p className="mt-3 text-[15px] leading-[1.6] text-muted max-w-[400px] mx-auto">
                Your document has been attached directly to case{" "}
                <span className="font-mono-data text-[14px] text-ink whitespace-nowrap">{data?.caseNumber}</span>{" "}
                at <span className="font-medium text-ink">{data?.organisationName}</span>. You can safely
                close this tab.
              </p>
            </div>
          ) : data ? (
            <>
              <p className="text-[14px] text-muted">
                <span className="font-medium text-ink">{data.organisationName}</span> is requesting
              </p>
              <h1 className="font-display mt-2 text-[30px] sm:text-[34px] leading-[1.08] font-semibold text-balance break-words">
                {data.title}
              </h1>
              {data.instructions && (
                <p className="mt-3 text-[15px] leading-[1.6] text-ink-soft">{data.instructions}</p>
              )}
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
                <span>
                  Case <span className="font-mono-data text-[12.5px]">{data.caseNumber}</span>
                </span>
                <span>Expires {formatShortDate(data.expiresAt)}</span>
              </div>

              <h2 className="mt-7 text-[14px] font-semibold tracking-[-0.012em]">What to send</h2>
              <ul className="mt-2 border-y border-line divide-y divide-line text-[15px] leading-[1.5]">
                {data.requestedItems.map((item, idx) => (
                  <li key={idx} className="py-3 flex items-start gap-3">
                    <span className="mt-[8px] w-1.5 h-1.5 rounded-full bg-steel shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{item}</span>
                  </li>
                ))}
              </ul>

              <form onSubmit={onSubmit} className="mt-7 space-y-5">
                <label
                  className={`flex flex-col items-center justify-center px-5 py-9 rounded-[var(--radius-panel)] border border-dashed text-center transition-colors cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-steel-ink ${
                    file
                      ? "border-steel bg-steel-soft"
                      : "border-line-strong bg-surface hover:border-steel hover:bg-steel-soft/50"
                  }`}
                >
                  {file ? (
                    <FileCheck2 className="w-6 h-6 text-steel-ink" strokeWidth={1.7} />
                  ) : (
                    <UploadCloud className="w-6 h-6 text-muted" strokeWidth={1.7} />
                  )}
                  <span className="mt-2.5 text-[15px] font-medium break-all">
                    {file ? file.name : "Choose a file or take a photo"}
                  </span>
                  <span className="mt-1 text-[13px] text-muted">
                    {file
                      ? `${Math.max(1, Math.round(file.size / 1024))} KB, ready to send`
                      : "PDF, PNG, JPG, or WEBP, up to 20 MB"}
                  </span>
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.eml"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>

                <div>
                  <label htmlFor="note" className="field-label">Add a note (optional)</label>
                  <textarea
                    id="note"
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Policy numbers, dates, or anything the team should know"
                    className="field field-lg w-full"
                  />
                </div>

                {submitError && <AlertBanner tone="error">{submitError}</AlertBanner>}

                <button type="submit" disabled={submitting} className="btn btn-primary btn-lg w-full">
                  {submitting ? "Sending securely…" : "Send securely"}
                </button>
              </form>
            </>
          ) : null}
        </main>

        {data && !submitted && (
          <p className="mt-7 text-center text-[12.5px] leading-[1.6] text-muted">
            Secured by Carrow. This link expires automatically after submission.
          </p>
        )}
      </div>
    </div>
  );
}
