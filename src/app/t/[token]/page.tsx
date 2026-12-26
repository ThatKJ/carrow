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
    <div className="min-h-screen bg-white text-[#030712] flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[300px] rounded-full bg-[radial-gradient(ellipse_at_top,rgba(143,176,210,0.16)_0%,rgba(255,255,255,0)_70%)]"
      />

      <div className="relative w-full max-w-[540px] animate-subtle">
        <div className="flex items-center justify-between mb-5 px-1">
          <CarrowLogo size={22} />
          <span className="inline-flex items-center gap-1.5 font-mono-data text-[10.5px] uppercase tracking-[0.06em] text-[#171C33] bg-[#EBF3FA] border border-[#8FB0D2]/40 px-3 py-1 rounded-full">
            <Lock className="w-3 h-3" /> Zero-login link
          </span>
        </div>

        <div className="bg-white border border-black/[0.08] rounded-[24px] p-6 sm:p-8 shadow-[0_24px_70px_-28px_rgba(3,7,18,0.12)]">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#6B7280] font-mono-data">
              Verifying secure request link…
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <AlertCircle className="w-9 h-9 text-rose-600 mx-auto mb-3" />
              <h1 className="font-display text-[22px] font-semibold text-[#030712]">
                Link unavailable
              </h1>
              <p className="mt-1.5 text-[13.5px] text-[#6B7280]">{error}</p>
            </div>
          ) : submitted ? (
            <div className="py-10 text-center space-y-2.5">
              <CheckCircle2 className="w-10 h-10 text-[#030712] mx-auto" />
              <h1 className="font-display text-[24px] font-semibold text-[#030712]">
                Received — thank you
              </h1>
              <p className="text-[14px] leading-relaxed text-[#6B7280] max-w-[400px] mx-auto">
                Your document has been attached directly to case{" "}
                <span className="font-mono-data font-medium text-[#030712]">
                  {data?.caseNumber}
                </span>{" "}
                at <strong className="text-[#030712]">{data?.organisationName}</strong>. You can
                safely close this tab.
              </p>
            </div>
          ) : data ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6B7280]">
                <span className="font-medium text-[#171C33]">{data.organisationName}</span>
                <span className="font-mono-data">
                  {data.caseNumber} · Expires {formatShortDate(data.expiresAt)}
                </span>
              </div>
              <h1 className="font-display mt-2.5 text-[26px] leading-[1.12] font-semibold text-[#030712]">
                {data.title}
              </h1>
              {data.instructions && (
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#171C33]/75">
                  {data.instructions}
                </p>
              )}

              <div className="mt-5 p-4 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC]">
                <div className="font-mono-data text-[10.5px] uppercase tracking-[0.08em] text-[#6B7280] mb-2.5">
                  Requested items
                </div>
                <ul className="space-y-2 text-[13.5px] text-[#030712]">
                  {data.requestedItems.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#030712] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <form onSubmit={onSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-[#171C33] mb-1.5">
                    Upload document or photo
                  </label>
                  <label
                    className={`flex flex-col items-center justify-center gap-1.5 px-4 py-7 rounded-2xl border border-dashed transition-colors cursor-pointer text-center ${
                      file
                        ? "border-[#8FB0D2] bg-[#EBF3FA]/50"
                        : "border-[#D1D5DB] bg-[#F8FAFC] hover:bg-[#EBF3FA]/30"
                    }`}
                  >
                    {file ? (
                      <FileCheck2 className="w-6 h-6 text-[#030712]" />
                    ) : (
                      <UploadCloud className="w-6 h-6 text-[#6B7280]" />
                    )}
                    <span className="text-[13.5px] font-medium text-[#030712]">
                      {file ? file.name : "Tap to choose a file or take a photo"}
                    </span>
                    <span className="font-mono-data text-[11px] text-[#6B7280]">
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
                  <label className="block text-[12.5px] font-medium text-[#171C33] mb-1.5">
                    Add a note (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Include policy numbers, dates, or any quick note for the team…"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5E7EB] bg-white text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#8FB0D2]/40 focus:border-[#030712]"
                  />
                </div>

                {submitError && (
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-[12.5px] text-rose-800">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-full bg-[#000000] text-white text-[14px] font-medium hover:bg-[#171C33] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? "Sending securely…" : "Send securely"}
                </button>
              </form>
            </>
          ) : null}
        </div>

        <p className="mt-5 text-center font-mono-data text-[11px] text-[#6B7280]">
          Secured by Carrow · Direct upload link · Expires automatically after submission
        </p>
      </div>
    </div>
  );
}
