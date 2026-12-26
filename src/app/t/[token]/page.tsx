"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Lock, UploadCloud, AlertCircle, FileCheck2 } from "lucide-react";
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
    <div className="min-h-screen bg-[#F7F6F2] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[540px] animate-subtle">
        <div className="flex items-center justify-between mb-5 px-1">
          <CarrowLogo size={22} />
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#0F5132] font-medium bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-full">
            <Lock className="w-3 h-3" /> No account needed
          </span>
        </div>

        <div className="bg-white border border-[#E5E3DC] rounded-2xl p-6 sm:p-7 shadow-[0_16px_48px_-24px_rgba(20,20,19,0.14)]">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-stone-500">
              Verifying secure request link…
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <AlertCircle className="w-9 h-9 text-rose-600 mx-auto mb-3" />
              <h1 className="font-display text-[22px] font-medium text-stone-950">
                Link unavailable
              </h1>
              <p className="mt-1.5 text-[13.5px] text-stone-600">{error}</p>
            </div>
          ) : submitted ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#0F5132] mx-auto" />
              <h1 className="font-display text-[24px] font-medium text-stone-950">
                Received — thank you
              </h1>
              <p className="text-[14px] leading-relaxed text-stone-600 max-w-[400px] mx-auto">
                Your document has been attached directly to case{" "}
                <span className="font-mono-data font-semibold text-stone-900">
                  {data?.caseNumber}
                </span>{" "}
                at <strong>{data?.organisationName}</strong>. You can safely close this tab.
              </p>
            </div>
          ) : data ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-stone-500">
                <span className="font-medium text-stone-700">{data.organisationName}</span>
                <span className="font-mono-data">
                  {data.caseNumber} · Expires {formatShortDate(data.expiresAt)}
                </span>
              </div>
              <h1 className="font-display mt-2 text-[26px] leading-[1.15] font-medium text-stone-950">
                {data.title}
              </h1>
              {data.instructions && (
                <p className="mt-2.5 text-[14px] leading-relaxed text-stone-600">
                  {data.instructions}
                </p>
              )}

              <div className="mt-5 p-4 rounded-xl border border-[#E5E3DC] bg-[#FAFAF9]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  What we need from you
                </div>
                <ul className="space-y-2 text-[13.5px] text-stone-800">
                  {data.requestedItems.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#0F5132] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <form onSubmit={onSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-stone-800 mb-1.5">
                    Upload document or photo
                  </label>
                  <label
                    className={`flex flex-col items-center justify-center gap-1.5 px-4 py-6 rounded-xl border border-dashed transition-colors cursor-pointer text-center ${
                      file
                        ? "border-emerald-300 bg-emerald-50/40"
                        : "border-stone-300 bg-[#FAFAF9] hover:bg-stone-100/70"
                    }`}
                  >
                    {file ? (
                      <FileCheck2 className="w-6 h-6 text-[#0F5132]" />
                    ) : (
                      <UploadCloud className="w-6 h-6 text-stone-400" />
                    )}
                    <span className="text-[13.5px] font-medium text-stone-900">
                      {file ? file.name : "Tap to choose a file or take a photo"}
                    </span>
                    <span className="text-[11.5px] text-stone-500">
                      {file
                        ? `${Math.max(1, Math.round(file.size / 1024))} KB ready to send`
                        : "PDF, PNG, JPG, or WEBP · Up to 20 MB"}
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
                  <label className="block text-[12.5px] font-medium text-stone-800 mb-1.5">
                    Add a note (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Include policy numbers, dates, or any quick note for the team…"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E3DC] bg-white text-[13.5px]"
                  />
                </div>

                {submitError && (
                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-[12.5px] text-rose-800">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-[#141413] text-white text-[14px] font-medium hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? "Sending securely…" : "Send securely"}
                </button>
              </form>
            </>
          ) : null}
        </div>

        <p className="mt-4 text-center text-[11.5px] text-stone-500">
          Secured by Carrow · Direct upload link · Expires automatically after submission
        </p>
      </div>
    </div>
  );
}
