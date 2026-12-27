"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UploadCloud, Search, SlidersHorizontal } from "lucide-react";
import { StatusBadge, formatDateTime, humanizeLabel } from "@/components/status-badge";
import { PageHeader, PageSkeleton, EmptyState, AlertBanner, Confidence } from "@/components/ui";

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
    <div className="space-y-6">
      <PageHeader
        title="Inbox"
        description="Drop letters, COIs, PDFs, or emails—Carrow reads key facts and opens a case automatically."
        actions={
          <details className="relative group">
            <summary className="btn btn-secondary list-none [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal className="w-3.5 h-3.5 text-muted" />
              Advanced
            </summary>
            <div className="absolute left-0 sm:left-auto sm:right-0 top-[calc(100%+8px)] z-20 w-[300px] max-w-[calc(100vw-32px)] p-4 rounded-2xl border border-line bg-white shadow-float animate-subtle">
              <label htmlFor="pipeline" className="field-label">
                Extraction engine
              </label>
              <select
                id="pipeline"
                value={pipelineMode}
                onChange={(e) =>
                  setPipelineMode(e.target.value as "carrow_hybrid" | "tesseract_basic")
                }
                className="field w-full"
              >
                <option value="carrow_hybrid">Carrow Standard (evidence highlights)</option>
                <option value="tesseract_basic">Plain OCR baseline</option>
              </select>
            </div>
          </details>
        }
      />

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
        className={`group relative overflow-hidden flex items-center gap-4 sm:gap-5 px-5 sm:px-6 py-6 rounded-[var(--radius-panel)] border border-dashed transition-colors cursor-pointer focus-within:border-ink ${
          dragActive
            ? "border-ink bg-steel-soft"
            : "border-line-strong bg-surface hover:border-steel hover:bg-steel-soft/60"
        }`}
      >
        <span
          className={`w-12 h-12 shrink-0 rounded-full bg-white border border-line grid place-items-center transition-transform duration-500 ease-spring ${
            dragActive ? "scale-110" : "group-hover:-translate-y-0.5"
          }`}
        >
          <UploadCloud className="w-5 h-5" strokeWidth={1.7} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-medium tracking-[-0.015em]">
            {uploading
              ? "Reading documents and creating cases…"
              : "Drop PDFs, scans, photos, or emails here — or click to upload"}
          </span>
          <span className="block mt-1 text-[13px] leading-[1.5] text-muted">
            Up to 20 files at once, with automatic duplicate detection and security screening.
          </span>
        </span>
        {uploading && (
          <span className="absolute inset-x-0 bottom-0 h-[2px] bg-ink animate-pulse" aria-hidden="true" />
        )}
        <input
          type="file"
          multiple
          className="sr-only"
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

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
        <div className="relative col-span-2 sm:w-[320px]">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.7} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search documents or case number"
            placeholder="Search documents or case #"
            className="field w-full pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="field"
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
          aria-label="Filter by security alerts"
          className="field"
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
          {/* Mobile */}
          <div className="md:hidden panel overflow-hidden divide-y divide-line">
            {docs.map((d) => {
              const flags = JSON.parse(d.security_flags_json || "[]") as Array<{ code: string }>;
              return (
                <div key={d.id} className="px-4 py-4">
                  <Link
                    href={`/app/documents/${d.id}`}
                    className="block text-[15px] font-medium leading-[1.35] tracking-[-0.012em] break-words"
                  >
                    {d.case_title || humanizeLabel(d.intent)}
                  </Link>
                  <div className="mt-1 text-[12px] text-muted truncate font-mono-data">
                    {d.filename}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12.5px] text-muted">
                    <StatusBadge value={d.status} />
                    {flags.length > 0 && (
                      <span className="text-rose-700 font-medium">Security alert</span>
                    )}
                    {d.duplicate_of_id && <span>Duplicate</span>}
                    {d.case_id && (
                      <Link
                        href={`/app/cases/${d.case_id}`}
                        className="text-link font-mono-data text-[12px]"
                      >
                        {d.case_number}
                      </Link>
                    )}
                    <span className="ml-auto tabular-nums">{formatDateTime(d.created_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop */}
          <div className="hidden md:block panel overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line">
                <tr>
                  <th className="th pl-5">Correspondence</th>
                  <th className="th">Status</th>
                  <th className="th hidden lg:table-cell">Category</th>
                  <th className="th">Confidence</th>
                  <th className="th">Case</th>
                  <th className="th hidden xl:table-cell">Source</th>
                  <th className="th pr-5 !text-right">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {docs.map((d) => {
                  const flags = JSON.parse(d.security_flags_json || "[]") as Array<{
                    code: string;
                  }>;
                  return (
                    <tr key={d.id} className="row-hover">
                      <td className="py-3.5 pl-5 pr-3 max-w-0 w-[42%]">
                        <Link
                          href={`/app/documents/${d.id}`}
                          className="block truncate text-[14px] font-medium tracking-[-0.01em] hover:underline underline-offset-4 decoration-line-strong"
                        >
                          {d.case_title || d.filename}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2.5 text-[12px] text-muted">
                          <span className="font-mono-data truncate">{d.filename}</span>
                          <span className="shrink-0">
                            {d.page_count} {d.page_count === 1 ? "page" : "pages"}
                          </span>
                          {d.duplicate_of_id && (
                            <span className="shrink-0 text-ink-soft font-medium">Duplicate</span>
                          )}
                          {flags.length > 0 && (
                            <span className="shrink-0 text-rose-700 font-medium">Security alert</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge value={d.status} />
                      </td>
                      <td className="py-3.5 px-3 text-ink-soft whitespace-nowrap hidden lg:table-cell">
                        {humanizeLabel(d.intent)}
                      </td>
                      <td className="py-3.5 px-3">
                        <Confidence value={d.overall_confidence} />
                      </td>
                      <td className="py-3.5 px-3 font-mono-data text-[12px] whitespace-nowrap">
                        {d.case_id ? (
                          <Link href={`/app/cases/${d.case_id}`} className="text-link">
                            {d.case_number}
                          </Link>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-ink-soft hidden xl:table-cell">
                        {humanizeLabel(d.channel)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right text-muted tabular-nums whitespace-nowrap">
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
