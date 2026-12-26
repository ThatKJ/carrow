"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  Copy,
  Save,
} from "lucide-react";
import { StatusBadge, formatDateTime } from "@/components/status-badge";
import type { BoundingBox, ExtractedFieldRecord, SecurityFlag } from "@/lib/types";

interface DocDetail {
  document: {
    id: string;
    filename: string;
    mime_type: string;
    byte_size: number;
    sha256_hash: string;
    page_count: number;
    status: string;
    document_type: string | null;
    intent: string | null;
    language: string | null;
    urgency: string;
    overall_confidence: number;
    ocr_text: string | null;
    pipeline_version: string | null;
    processing_ms: number;
    security_flags_json: string;
    quality_warnings_json: string;
    duplicate_of_id: string | null;
    channel: string;
    created_at: string;
  };
  pages: Array<{
    id: string;
    page_number: number;
    width_px: number;
    height_px: number;
    ocr_text: string;
    avg_confidence: number;
    has_image: number;
  }>;
  fields: ExtractedFieldRecord[];
  linkedCase: {
    id: string;
    case_number: string;
    title: string;
    status: string;
    department: string;
  } | null;
  duplicateDoc: { id: string; filename: string; created_at: string } | null;
  availableCases: Array<{ id: string; case_number: string; title: string }>;
}

export default function DocumentViewerPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<DocDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState(1);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<"fields" | "ocr">("fields");
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/documents/${id}`);
    if (res.ok) {
      const json = (await res.json()) as DocDetail;
      setData(json);
      const map: Record<string, string> = {};
      for (const f of json.fields) map[f.id] = f.field_value ?? "";
      setEditing(map);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <div className="py-20 text-center text-[13px] text-zinc-500">Loading document…</div>;
  }
  if (!data) {
    return <div className="py-20 text-center text-[13px] text-zinc-500">Document not found.</div>;
  }

  const { document: doc, pages, fields, linkedCase, duplicateDoc, availableCases } = data;
  const page = pages.find((p) => p.page_number === activePage) ?? pages[0];
  const flags = JSON.parse(doc.security_flags_json || "[]") as SecurityFlag[];
  const warnings = JSON.parse(doc.quality_warnings_json || "[]") as string[];

  const pageFields = fields.filter((f) => {
    if (!f.bbox_json) return false;
    return f.page_number === (page?.page_number ?? 1);
  });

  async function saveField(fieldId: string) {
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/documents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_field",
        fieldId,
        value: editing[fieldId]?.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not save field.");
    else {
      setMsg("Field updated & recorded in audit ledger.");
      await load();
    }
  }

  async function verifyDoc() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/documents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify" }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) setErr(json.error || "Verification failed.");
    else {
      setMsg("Document marked verified.");
      await load();
    }
  }

  async function reprocess(mode: "carrow_hybrid" | "tesseract_basic") {
    setBusy(true);
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/documents/${id}/reprocess`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) setErr(json.error || "Reprocess failed.");
    else {
      setMsg(`Reprocessed with ${mode} (confidence ${Math.round(json.overallConfidence * 100)}%).`);
      await load();
    }
  }

  async function linkCase(caseId: string) {
    if (!caseId) return;
    const res = await fetch(`/api/documents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "link_case", caseId }),
    });
    if (res.ok) {
      setMsg("Document linked to case.");
      await load();
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/app/inbox"
            className="p-1.5 rounded-md border border-zinc-200 hover:bg-zinc-50 text-zinc-600"
            aria-label="Back to inbox"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[18px] font-semibold tracking-[-0.02em] truncate max-w-[420px]">
                {doc.filename}
              </h1>
              <StatusBadge value={doc.status} />
              <span className="font-mono-data text-[11px] text-zinc-500">
                {Math.round(doc.overall_confidence * 100)}% conf · {doc.pipeline_version}
              </span>
            </div>
            <div className="text-[11.5px] text-zinc-500 font-mono-data truncate">
              SHA-256 {doc.sha256_hash.slice(0, 16)}… · {doc.channel} ·{" "}
              {formatDateTime(doc.created_at)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={`/api/documents/${doc.id}/file`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12px] text-zinc-700 hover:bg-zinc-50"
          >
            Original file <ExternalLink className="w-3 h-3" />
          </a>
          <button
            disabled={busy}
            onClick={() => reprocess("carrow_hybrid")}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12px] text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3 h-3" /> Re-extract
          </button>
          <button
            disabled={busy || doc.status === "verified"}
            onClick={verifyDoc}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-950 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {doc.status === "verified" ? "Verified" : "Mark verified"}
          </button>
        </div>
      </div>

      {/* Banners */}
      {flags.length > 0 && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 space-y-1.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-rose-800">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Security Quarantine — Untrusted Document Content Flagged
          </div>
          {flags.map((f, idx) => (
            <div key={idx} className="text-[12px] text-rose-700">
              <strong className="font-mono-data">[{f.code}]</strong> {f.message}{" "}
              <span className="font-mono-data bg-rose-100 px-1 rounded">
                &ldquo;{f.evidence}&rdquo;
              </span>
            </div>
          ))}
        </div>
      )}

      {duplicateDoc && (
        <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center gap-2 text-[12.5px] text-zinc-700">
          <Copy className="w-4 h-4 text-zinc-500 shrink-0" />
          Exact SHA-256 duplicate of{" "}
          <Link
            href={`/app/documents/${duplicateDoc.id}`}
            className="font-medium text-blue-700 underline underline-offset-2"
          >
            {duplicateDoc.filename}
          </Link>
        </div>
      )}

      {warnings.map((w, i) => (
        <div
          key={i}
          className="p-2.5 rounded-md border border-amber-200 bg-amber-50 text-[12px] text-amber-800"
        >
          {w}
        </div>
      ))}

      {msg && (
        <div className="p-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-[12.5px] text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-2.5 rounded-md border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
          {err}
        </div>
      )}

      {/* Split-Screen Review */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left: Scan + SVG BBox overlays */}
        <div className="lg:col-span-7 rounded-lg border border-zinc-200 bg-zinc-50 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-zinc-200 bg-white flex items-center justify-between text-[12px]">
            <div className="font-medium text-zinc-800">
              Original Scan & Evidence Overlay
            </div>
            {pages.length > 1 && (
              <div className="flex items-center gap-1.5 font-mono-data">
                <button
                  onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                  className="px-2 py-0.5 border border-zinc-200 rounded bg-white cursor-pointer"
                >
                  Prev
                </button>
                <span className="text-zinc-600">
                  {activePage}/{pages.length}
                </span>
                <button
                  onClick={() =>
                    setActivePage((p) => Math.min(pages.length, p + 1))
                  }
                  className="px-2 py-0.5 border border-zinc-200 rounded bg-white cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <div className="p-4 flex justify-center overflow-auto max-h-[760px]">
            {page && page.has_image ? (
              <div className="relative inline-block border border-zinc-200 bg-white shadow-xs max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/documents/${doc.id}/pages/${page.page_number}`}
                  alt={`Page ${page.page_number} of ${doc.filename}`}
                  className="block max-w-full h-auto"
                />
                <svg
                  viewBox={`0 0 ${page.width_px} ${page.height_px}`}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {pageFields.map((f) => {
                    const b = JSON.parse(f.bbox_json!) as BoundingBox;
                    const active = selectedFieldId === f.id;
                    const stroke = active
                      ? "#2563EB"
                      : f.confidence >= 0.72
                        ? "#059669"
                        : "#D97706";
                    const fill = active
                      ? "rgba(37,99,235,0.22)"
                      : f.confidence >= 0.72
                        ? "rgba(5,150,105,0.08)"
                        : "rgba(217,119,6,0.12)";
                    return (
                      <rect
                        key={f.id}
                        x={b.x - 4}
                        y={b.y - 3}
                        width={b.w + 8}
                        height={b.h + 6}
                        rx={4}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={active ? 4 : 2}
                      />
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="w-full p-5 rounded-md border border-zinc-200 bg-white font-mono-data text-[12px] whitespace-pre-wrap text-zinc-700 leading-relaxed">
                {page?.ocr_text || doc.ocr_text || "No readable text extracted."}
              </div>
            )}
          </div>
        </div>

        {/* Right: Structured Fields & Case Link */}
        <div className="lg:col-span-5 space-y-4">
          {/* Linked Case Card */}
          <div className="p-4 rounded-lg border border-zinc-200 bg-white">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-2">
              Linked Case
            </div>
            {linkedCase ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/app/cases/${linkedCase.id}`}
                    className="font-mono-data text-[12px] font-medium text-blue-700 hover:underline"
                  >
                    {linkedCase.case_number}
                  </Link>
                  <div className="text-[13px] text-zinc-900 truncate">
                    {linkedCase.title}
                  </div>
                  <div className="text-[11.5px] text-zinc-500">
                    {linkedCase.department}
                  </div>
                </div>
                <StatusBadge value={linkedCase.status} />
              </div>
            ) : (
              <select
                onChange={(e) => linkCase(e.target.value)}
                defaultValue=""
                className="w-full px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12.5px]"
              >
                <option value="">Assign to existing case…</option>
                {availableCases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.case_number} — {c.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Fields / OCR Tabs */}
          <div className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
            <div className="flex border-b border-zinc-200 bg-zinc-50">
              <button
                onClick={() => setRightTab("fields")}
                className={`flex-1 py-2.5 text-[12.5px] font-medium cursor-pointer ${
                  rightTab === "fields"
                    ? "bg-white text-zinc-950 border-b-2 border-zinc-950"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Extracted Fields ({fields.length})
              </button>
              <button
                onClick={() => setRightTab("ocr")}
                className={`flex-1 py-2.5 text-[12.5px] font-medium cursor-pointer ${
                  rightTab === "ocr"
                    ? "bg-white text-zinc-950 border-b-2 border-zinc-950"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Raw OCR Text
              </button>
            </div>

            {rightTab === "fields" ? (
              <div className="divide-y divide-zinc-200 max-h-[580px] overflow-y-auto">
                {fields.map((f) => {
                  const hasBbox = Boolean(f.bbox_json);
                  const isSel = selectedFieldId === f.id;
                  return (
                    <div
                      key={f.id}
                      onClick={() => {
                        setSelectedFieldId(f.id);
                        if (hasBbox) setActivePage(f.page_number);
                      }}
                      className={`p-3.5 transition-colors cursor-pointer ${
                        isSel ? "bg-blue-50/50" : "hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11.5px] font-medium text-zinc-600">
                          {f.field_label}
                        </span>
                        <div className="flex items-center gap-1.5 font-mono-data text-[10.5px]">
                          {f.human_corrected === 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              edited
                            </span>
                          )}
                          {hasBbox && (
                            <span className="text-zinc-400">p.{f.page_number}</span>
                          )}
                          <span
                            className={
                              f.confidence >= 0.72
                                ? "text-emerald-700"
                                : f.confidence > 0
                                  ? "text-amber-700"
                                  : "text-zinc-400"
                            }
                          >
                            {Math.round(f.confidence * 100)}%
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          value={editing[f.id] ?? ""}
                          placeholder="Not present in document"
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            setEditing((prev) => ({
                              ...prev,
                              [f.id]: e.target.value,
                            }))
                          }
                          className="flex-1 px-2.5 py-1.5 rounded-md border border-zinc-200 text-[12.5px] font-mono-data bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                        <button
                          title="Save correction"
                          aria-label={`Save ${f.field_label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            saveField(f.id);
                          }}
                          className="p-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {f.normalized_value && f.normalized_value !== f.field_value && (
                        <div className="mt-1 text-[11px] font-mono-data text-zinc-400">
                          normalized: {f.normalized_value}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 max-h-[580px] overflow-y-auto font-mono-data text-[11.5px] whitespace-pre-wrap text-zinc-700 leading-relaxed">
                {doc.ocr_text || "No text extracted."}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
