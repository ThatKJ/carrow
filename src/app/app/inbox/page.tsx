"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UploadCloud, Search, AlertTriangle, Copy } from "lucide-react";
import { StatusBadge, formatDateTime } from "@/components/status-badge";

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
        status?: string;
        securityFlagged?: boolean;
        duplicateOfId?: string | null;
        error?: string;
      }>;
      const okCount = results.filter((r) => r.ok).length;
      const flagCount = results.filter((r) => r.securityFlagged).length;
      const dupCount = results.filter((r) => r.duplicateOfId).length;
      const failMsgs = results.filter((r) => !r.ok).map((r) => `${r.filename}: ${r.error}`);

      setUploadMsg(
        `Processed ${okCount}/${results.length} file(s)` +
          (flagCount ? ` · ${flagCount} quarantined` : "") +
          (dupCount ? ` · ${dupCount} duplicate(s) detected` : "")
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
            Document Inbox
          </h1>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Upload PDFs, images, or correspondence batches for local OCR, bbox grounding, and case creation.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[12px]">
          <span className="text-zinc-500">Pipeline:</span>
          <select
            value={pipelineMode}
            onChange={(e) =>
              setPipelineMode(e.target.value as "carrow_hybrid" | "tesseract_basic")
            }
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white font-mono-data text-[12px]"
          >
            <option value="carrow_hybrid">carrow_hybrid (TSV bbox)</option>
            <option value="tesseract_basic">tesseract_basic (baseline)</option>
          </select>
        </div>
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
        className={`flex flex-col items-center justify-center gap-1.5 p-7 rounded-xl border border-dashed transition-colors cursor-pointer ${
          dragActive
            ? "border-blue-600 bg-blue-50/50"
            : "border-zinc-300 bg-zinc-50/70 hover:bg-zinc-100/70"
        }`}
      >
        <UploadCloud className="w-6 h-6 text-zinc-500" />
        <span className="text-[13.5px] font-medium text-zinc-900">
          {uploading
            ? "Validating, rasterizing & extracting correspondence…"
            : "Drop PDF, PNG, JPG, WEBP, TXT, or EML files here — or click to browse"}
        </span>
        <span className="text-[11.5px] text-zinc-500">
          Up to 20 files per batch · 20 MB max/file · Magic-byte verified · SHA-256 deduplicated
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

      {uploadMsg && (
        <div className="p-3 rounded-md border border-emerald-200 bg-emerald-50 text-[12.5px] text-emerald-800">
          {uploadMsg}
        </div>
      )}
      {uploadErr && (
        <div className="p-3 rounded-md border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
          {uploadErr}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-[340px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search filename, OCR text, or case #…"
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-zinc-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
        >
          <option value="all">All statuses</option>
          <option value="extracted">Extracted</option>
          <option value="needs_review">Needs review</option>
          <option value="verified">Verified</option>
          <option value="quarantined">Quarantined</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={securityFilter}
          onChange={(e) => setSecurityFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
        >
          <option value="all">All security states</option>
          <option value="flagged">Security flagged only</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[11.5px] uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2.5 px-4 font-medium">Document</th>
              <th className="py-2.5 px-3 font-medium">Status</th>
              <th className="py-2.5 px-3 font-medium">Intent / Lang</th>
              <th className="py-2.5 px-3 font-medium">Conf</th>
              <th className="py-2.5 px-3 font-medium">Case</th>
              <th className="py-2.5 px-3 font-medium">Channel</th>
              <th className="py-2.5 px-4 font-medium text-right">Received</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-zinc-500">
                  Loading documents…
                </td>
              </tr>
            ) : docs.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-zinc-500">
                  No documents match your filter.
                </td>
              </tr>
            ) : (
              docs.map((d) => {
                const flags = JSON.parse(d.security_flags_json || "[]") as Array<{
                  code: string;
                }>;
                return (
                  <tr key={d.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-2.5 px-4">
                      <Link
                        href={`/app/documents/${d.id}`}
                        className="font-medium text-zinc-950 hover:text-blue-700 transition-colors flex items-center gap-2"
                      >
                        <span className="truncate max-w-[260px]">{d.filename}</span>
                        {d.duplicate_of_id && (
                          <span
                            title="Exact SHA-256 duplicate"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-mono-data text-zinc-600"
                          >
                            <Copy className="w-2.5 h-2.5" /> DUP
                          </span>
                        )}
                        {flags.length > 0 && (
                          <span
                            title="Security flag detected"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px] font-mono-data text-rose-700"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" /> FLAG
                          </span>
                        )}
                      </Link>
                      <div className="text-[11px] text-zinc-400 font-mono-data">
                        {d.page_count}p · {Math.round(d.byte_size / 1024)} KB ·{" "}
                        {d.processing_ms}ms
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge value={d.status} />
                    </td>
                    <td className="py-2.5 px-3 text-[12px] text-zinc-600">
                      <span className="capitalize">
                        {(d.intent || "—").replace(/_/g, " ")}
                      </span>
                      <span className="ml-1.5 font-mono-data text-[10.5px] uppercase text-zinc-400">
                        {d.language || "?"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-data text-[12px]">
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
                    <td className="py-2.5 px-3 font-mono-data text-[12px]">
                      {d.case_id ? (
                        <Link
                          href={`/app/cases/${d.case_id}`}
                          className="text-blue-700 hover:underline"
                        >
                          {d.case_number}
                        </Link>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[12px] capitalize text-zinc-500">
                      {d.channel}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[11.5px] text-zinc-500 whitespace-nowrap">
                      {formatDateTime(d.created_at)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
