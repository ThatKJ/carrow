"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UploadCloud, Search, AlertTriangle, Copy, SlidersHorizontal } from "lucide-react";
import { StatusBadge, formatDateTime, humanizeLabel } from "@/components/status-badge";
import { PageSkeleton, EmptyState, AlertBanner } from "@/components/ui";

interface DocRow {
  id: string;
  filename: string;
  mime_type: string;
  byte_size: number;
  page_count: number;
  status: string;
  duplicate_of_id: string | null;
  document_type: string | null;
  intent: string | null;
  language: string | null;
  urgency: string;
  overall_confidence: number;
  processing_ms: number;
  channel: string;
  security_flags_json: string;
  case_id: string | null;
  case_number: string | null;
  case_title?: string | null;
  created_at: string;
}

export default function InboxPage() {
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [statusFilter, setStatusFilter] = useState("all");
  const [securityFilter, setSecurityFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [pipelineMode, setPipelineMode] = useState<"carrow_hybrid" | "tesseract_basic">(
    "carrow_hybrid"
  );

  const loadDocs = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (securityFilter === "flagged") params.set("security", "flagged");
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/documents?${params.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setDocs(json.documents ?? []);
    }
    setLoading(false);
  }, [statusFilter, securityFilter, query]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  async function handleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploading(true);
    setUploadMsg(null);
    setUploadErr(null);

    try {
      const form = new FormData();
      form.append("mode", pipelineMode);
      for (const f of files) form.append("files", f);
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) {
        setUploadErr(json.error || "Upload failed.");
        return;
      }
      const results = (json.results ?? []) as Array<{
        filename: string;
        ok: boolean;
        securityFlagged?: boolean;
        duplicateOfId?: string | null;
        error?: string;
      }>;
      const okCount = results.filter((r) => r.ok).length;
      const flagCount = results.filter((r) => r.securityFlagged).length;
      const dupCount = results.filter((r) => r.duplicateOfId).length;
      const failMsgs = results.filter((r) => !r.ok).map((r) => `${r.filename}: ${r.error}`);

      setUploadMsg(
        `Processed ${okCount} of ${results.length} ${results.length === 1 ? "file" : "files"}` +
          (flagCount ? ` · ${flagCount} held in quarantine` : "") +
          (dupCount ? ` · ${dupCount} duplicate detected` : "")
      );
      if (failMsgs.length > 0) setUploadErr(failMsgs.join(" | "));
      await loadDocs();
    } catch {
      setUploadErr("Network error during upload.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-stone-950">
            Inbox
          </h1>
          <p className="text-[13px] text-stone-500 mt-0.5">
            Drop letters, COIs, PDFs, or emails—Carrow reads key facts and opens a case automatically.
          </p>
        </div>

        <details className="text-[12px] text-stone-600">
          <summary className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 cursor-pointer list-none">
            <SlidersHorizontal className="w-3.5 h-3.5 text-stone-400" />
            Advanced
          </summary>
          <div className="mt-2 p-2.5 rounded-lg border border-stone-200 bg-white shadow-sm flex items-center gap-2">
            <span className="text-stone-500">Extraction engine:</span>
            <select
              value={pipelineMode}
              onChange={(e) =>
                setPipelineMode(e.target.value as "carrow_hybrid" | "tesseract_basic")
              }
              className="px-2 py-1 rounded border border-stone-200 bg-white text-[12px]"
            >
              <option value="carrow_hybrid">Carrow Standard (evidence highlights)</option>
              <option value="tesseract_basic">Plain OCR baseline</option>
            </select>
          </div>
        </details>
      </div>

      {/* Dropzone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-1.5 p-6 rounded-xl border border-dashed transition-colors cursor-pointer text-center ${
          dragActive
            ? "border-blue-600 bg-blue-50/50"
            : "border-stone-300 bg-white hover:bg-stone-50"
        }`}
      >
        <UploadCloud className="w-6 h-6 text-stone-400" />
        <span className="text-[13.5px] font-medium text-stone-900">
          {uploading
            ? "Reading documents and creating cases…"
            : "Drop PDFs, scans, photos, or emails here — or click to upload"}
        </span>
        <span className="text-[11.5px] text-stone-500">
          Up to 20 files at once · Automatic duplicate detection & security screening
        </span>
        <input
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.eml"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {uploadMsg && <AlertBanner tone="success">{uploadMsg}</AlertBanner>}
      {uploadErr && <AlertBanner tone="error">{uploadErr}</AlertBanner>}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px] sm:max-w-[340px]">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents or case #…"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-200 bg-white text-[13px]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-[12.5px]"
        >
          <option value="all">All statuses</option>
          <option value="needs_review">Needs review</option>
          <option value="extracted">Ready</option>
          <option value="verified">Verified</option>
          <option value="quarantined">Quarantined</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={securityFilter}
          onChange={(e) => setSecurityFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-[12.5px]"
        >
          <option value="all">All items</option>
          <option value="flagged">Security alerts only</option>
        </select>
      </div>

      {loading ? (
        <PageSkeleton rows={5} />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No documents found"
          description="Try clearing your filters or upload a new letter, COI, or invoice above."
        />
      ) : (
        <>
          {/* Mobile Card Layout (zero horizontal overflow) */}
          <div className="md:hidden space-y-2.5">
            {docs.map((d) => {
              const flags = JSON.parse(d.security_flags_json || "[]") as Array<{ code: string }>;
              return (
                <div
                  key={d.id}
                  className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/app/documents/${d.id}`}
                      className="text-[13.5px] font-medium text-stone-950 leading-snug break-words min-w-0"
                    >
                      {d.case_title || humanizeLabel(d.intent)}
                    </Link>
                    <StatusBadge value={d.status} />
                  </div>
                  <div className="text-[11.5px] text-stone-500 truncate font-mono-data">
                    {d.filename}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-stone-500">
                    <div className="flex items-center gap-2">
                      {d.case_id && (
                        <Link
                          href={`/app/cases/${d.case_id}`}
                          className="font-mono-data text-blue-700 font-medium"
                        >
                          {d.case_number}
                        </Link>
                      )}
                      <span>· {humanizeLabel(d.channel)}</span>
                      {flags.length > 0 && (
                        <span className="text-rose-700 font-medium">· Security alert</span>
                      )}
                    </div>
                    <span>{formatDateTime(d.created_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-stone-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-stone-50/80 border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Correspondence</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Confidence</th>
                  <th className="py-2.5 px-3 font-medium">Case</th>
                  <th className="py-2.5 px-3 font-medium">Source</th>
                  <th className="py-2.5 px-4 font-medium text-right">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {docs.map((d) => {
                  const flags = JSON.parse(d.security_flags_json || "[]") as Array<{
                    code: string;
                  }>;
                  return (
                    <tr key={d.id} className="hover:bg-stone-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          href={`/app/documents/${d.id}`}
                          className="font-medium text-stone-950 hover:text-blue-700 transition-colors flex items-center gap-2"
                        >
                          <span className="truncate max-w-[420px]">
                            {d.case_title || d.filename}
                          </span>
                          {d.duplicate_of_id && (
                            <span
                              title="Duplicate copy"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-[10px] font-medium text-stone-600"
                            >
                              <Copy className="w-2.5 h-2.5" /> Duplicate
                            </span>
                          )}
                          {flags.length > 0 && (
                            <span
                              title="Security alert"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px] font-medium text-rose-700"
                            >
                              <AlertTriangle className="w-2.5 h-2.5" /> Alert
                            </span>
                          )}
                        </Link>
                        <div className="text-[11px] text-stone-400 font-mono-data mt-0.5">
                          {d.filename} · {d.page_count} {d.page_count === 1 ? "page" : "pages"}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge value={d.status} />
                      </td>
                      <td className="py-3 px-3 text-[12.5px] text-stone-700">
                        {humanizeLabel(d.intent)}
                      </td>
                      <td className="py-3 px-3 font-mono-data text-[12px]">
                        <span
                          className={
                            d.overall_confidence >= 0.72
                              ? "text-emerald-700"
                              : "text-amber-700"
                          }
                        >
                          {Math.round(d.overall_confidence * 100)}%
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono-data text-[12px]">
                        {d.case_id ? (
                          <Link
                            href={`/app/cases/${d.case_id}`}
                            className="text-blue-700 hover:underline font-medium"
                          >
                            {d.case_number}
                          </Link>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[12px] text-stone-600">
                        {humanizeLabel(d.channel)}
                      </td>
                      <td className="py-3 px-4 text-right text-[11.5px] text-stone-500 whitespace-nowrap">
                        {formatDateTime(d.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
