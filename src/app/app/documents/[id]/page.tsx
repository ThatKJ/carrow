"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import { StatusBadge, formatDateTime, humanizeLabel } from "@/components/status-badge";
import {
  AlertBanner,
  BackLink,
  Confidence,
  EmptyState,
  PageSkeleton,
  Panel,
  Segmented,
} from "@/components/ui";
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
  // Facts on the case page deep-link here with ?field=, so the citation opens selected
  const linkedField = useSearchParams().get("field");
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(linkedField);
  const [hoverFieldId, setHoverFieldId] = useState<string | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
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

  const ready = data !== null;
  useEffect(() => {
    if (!ready || !linkedField) return;
    const f = data?.fields.find((x) => x.id === linkedField);
    if (f?.bbox_json) setActivePage(f.page_number);
    document.getElementById(`field-${linkedField}`)?.scrollIntoView({ block: "nearest" });
    // Run once per deep link, not after every save
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, linkedField]);

  if (loading) {
    return <PageSkeleton rows={6} />;
  }
  if (!data) {
    return (
      <EmptyState
        title="Document not found"
        description="It may belong to another workspace, or the link may be incomplete."
        action={
          <Link href="/app/inbox" className="btn btn-primary">
            Back to Inbox
          </Link>
        }
      />
    );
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

  /** Select from the field list: turn to the page and bring the mark into view. */
  function selectField(f: ExtractedFieldRecord) {
    setSelectedFieldId(f.id);
    if (!f.bbox_json) return;
    setActivePage(f.page_number);
    const target = pages.find((p) => p.page_number === f.page_number);
    const viewer = viewerRef.current;
    const img = viewer?.querySelector("img");
    if (!viewer || !img || !target) return;
    const box = JSON.parse(f.bbox_json) as BoundingBox;
    const y = (box.y / target.height_px) * img.clientHeight;
    const visible = y > viewer.scrollTop + 40 && y < viewer.scrollTop + viewer.clientHeight - 60;
    if (!visible) viewer.scrollTo({ top: Math.max(0, y - 140), behavior: "smooth" });
  }

  /** Select from the scan: reveal the matching field. */
  function selectMark(f: ExtractedFieldRecord) {
    setSelectedFieldId(f.id);
    setRightTab("fields");
    requestAnimationFrame(() =>
      document.getElementById(`field-${f.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    );
  }

  return (
    <div className="space-y-6">
      <BackLink href="/app/inbox" label="Inbox" />

      <div className="!-mt-2 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <StatusBadge value={doc.status} />
            <Confidence value={doc.overall_confidence} />
          </div>
          <h1 className="page-title mt-2.5 break-all">{doc.filename}</h1>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted tabular-nums">
            <span>{humanizeLabel(doc.channel)}</span>
            <span>{formatDateTime(doc.created_at)}</span>
            <span className="font-mono-data text-[12px] leading-[20px]" title={doc.sha256_hash}>
              SHA-256 {doc.sha256_hash.slice(0, 16)}…
            </span>
            {doc.pipeline_version && (
              <span className="font-mono-data text-[12px] leading-[20px]">{doc.pipeline_version}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap max-sm:w-full">
          <a href={`/api/documents/${doc.id}/file`} target="_blank" rel="noreferrer" className="btn btn-secondary">
            Original <ExternalLink className="w-3.5 h-3.5 text-muted" />
          </a>
          <button disabled={busy} onClick={() => reprocess("carrow_hybrid")} className="btn btn-secondary">
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} /> Re-extract
          </button>
          <button
            disabled={busy || doc.status === "verified"}
            onClick={verifyDoc}
            className="btn btn-primary max-sm:w-full"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
            {doc.status === "verified" ? "Verified" : "Mark verified"}
          </button>
        </div>
      </div>

      {flags.length > 0 && (
        <section role="alert" className="panel overflow-hidden !border-rose-200">
          <h2 className="px-5 py-3.5 panel-title text-rose-800 bg-rose-50/60 border-b border-rose-200">
            Held in security quarantine: untrusted content flagged
          </h2>
          <div className="divide-y divide-line">
            {flags.map((f, idx) => (
              <div key={idx} className="px-5 py-3.5 text-[13.5px] leading-[1.55]">
                {f.message}
                <blockquote className="mt-1.5 pl-3 border-l-2 border-rose-300 text-[13px] text-ink-soft break-words">
                  “{f.evidence}”
                </blockquote>
                <div className="mt-1.5 font-mono-data text-[12px] text-muted">{f.code}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {duplicateDoc && (
        <AlertBanner tone="info">
          Exact SHA-256 duplicate of{" "}
          <Link href={`/app/documents/${duplicateDoc.id}`} className="text-link">
            {duplicateDoc.filename}
          </Link>
        </AlertBanner>
      )}
      {warnings.map((w, i) => (
        <AlertBanner key={i} tone="warning">{w}</AlertBanner>
      ))}
      {msg && <AlertBanner tone="success">{msg}</AlertBanner>}
      {err && <AlertBanner tone="error">{err}</AlertBanner>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Scan with evidence marks */}
        <div className="min-w-0 lg:col-span-7 lg:sticky lg:top-6 panel overflow-hidden">
          <div className="h-12 pl-5 pr-3 border-b border-line flex items-center justify-between gap-3">
            <h2 className="panel-title">Original scan</h2>
            {pages.length > 1 && (
              <div className="flex items-center gap-1 text-[13px] tabular-nums">
                <button
                  onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                  disabled={activePage <= 1}
                  aria-label="Previous page"
                  className="btn btn-ghost btn-icon w-8 h-8"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-muted">
                  {activePage} of {pages.length}
                </span>
                <button
                  onClick={() => setActivePage((p) => Math.min(pages.length, p + 1))}
                  disabled={activePage >= pages.length}
                  aria-label="Next page"
                  className="btn btn-ghost btn-icon w-8 h-8"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={viewerRef}
            className="relative p-3 sm:p-6 bg-surface overflow-auto max-h-[70vh] lg:max-h-[calc(100vh-108px)]"
          >
            {page && page.has_image ? (
              // Sized by the image itself, so marks share the scan's exact box
              <div className="relative w-full max-w-[820px] mx-auto bg-white shadow-float">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/documents/${doc.id}/pages/${page.page_number}`}
                  alt={`Page ${page.page_number} of ${doc.filename}`}
                  width={page.width_px}
                  height={page.height_px}
                  className="block w-full h-auto"
                />
                <svg
                  viewBox={`0 0 ${page.width_px} ${page.height_px}`}
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full"
                  role="group"
                  aria-label="Evidence marks"
                >
                  {pageFields.map((f) => {
                    const b = JSON.parse(f.bbox_json!) as BoundingBox;
                    const active = selectedFieldId === f.id;
                    const lit = active || hoverFieldId === f.id;
                    const low = f.confidence < 0.72;
                    const pad = active ? 12 : 7;
                    const [x, y, w, h] = [b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2];
                    const t = Math.min(16, h / 2.4);
                    const color = low ? "#D97706" : lit ? "#3B6187" : "#8FB0D2";
                    return (
                      <g
                        key={f.id}
                        onClick={() => selectMark(f)}
                        onMouseEnter={() => setHoverFieldId(f.id)}
                        onMouseLeave={() => setHoverFieldId(null)}
                        className="cursor-pointer"
                      >
                        <title>{f.field_label}</title>
                        <rect x={x} y={y} width={w} height={h} fill={color} fillOpacity={active ? 0.26 : lit ? 0.22 : 0.16} />
                        <path
                          d={`M${x} ${y + t}V${y}H${x + t} M${x + w - t} ${y}H${x + w}V${y + t} M${x + w} ${y + h - t}V${y + h}H${x + w - t} M${x + t} ${y + h}H${x}V${y + h - t}`}
                          fill="none"
                          stroke={color}
                          strokeWidth={active ? 5 : 3}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="w-full p-5 sm:p-7 bg-white shadow-float font-mono-data text-[13px] whitespace-pre-wrap break-words leading-[1.7]">
                {page?.ocr_text || doc.ocr_text || "No readable text extracted."}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5 space-y-6">
          <Panel title="Linked case">
            {linkedCase ? (
              <Link href={`/app/cases/${linkedCase.id}`} className="group flex items-start justify-between gap-4 rounded">
                <div className="min-w-0">
                  <div className="text-[14px] font-medium leading-[1.4] tracking-[-0.01em] break-words group-hover:underline underline-offset-4 decoration-line-strong">
                    {linkedCase.title}
                  </div>
                  <div className="mt-1 flex gap-3 text-[12.5px] text-muted">
                    <span className="font-mono-data text-[12px]">{linkedCase.case_number}</span>
                    {linkedCase.department}
                  </div>
                </div>
                <StatusBadge value={linkedCase.status} />
              </Link>
            ) : (
              <select
                onChange={(e) => linkCase(e.target.value)}
                defaultValue=""
                aria-label="Assign to existing case"
                className="field w-full"
              >
                <option value="">Assign to existing case…</option>
                {availableCases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.case_number} — {c.title}
                  </option>
                ))}
              </select>
            )}
          </Panel>

          <section className="panel overflow-hidden">
            <div className="px-4 py-3 border-b border-line">
              <Segmented
                label="Extraction view"
                value={rightTab}
                onChange={setRightTab}
                options={[
                  { value: "fields", label: `Extracted fields (${fields.length})` },
                  { value: "ocr", label: "Raw OCR text" },
                ]}
              />
            </div>

            {rightTab === "fields" ? (
              <div className="divide-y divide-line">
                {fields.map((f) => {
                  const isSel = selectedFieldId === f.id;
                  const dirty = (editing[f.id] ?? "") !== (f.field_value ?? "");
                  return (
                    <form
                      key={f.id}
                      id={`field-${f.id}`}
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveField(f.id);
                      }}
                      onClick={() => selectField(f)}
                      onMouseEnter={() => setHoverFieldId(f.id)}
                      onMouseLeave={() => setHoverFieldId(null)}
                      className={`relative px-5 py-4 transition-colors cursor-pointer scroll-my-6 ${
                        isSel ? "bg-steel-soft/70" : "hover:bg-surface"
                      }`}
                    >
                      {isSel && <span className="absolute left-0 inset-y-0 w-[3px] bg-steel" aria-hidden="true" />}
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor={`in-${f.id}`} className="text-[13px] font-medium text-ink-soft">
                          {f.field_label}
                        </label>
                        <div className="flex items-center gap-3 text-[12px] text-muted">
                          {f.human_corrected === 1 && <span className="text-steel-ink font-medium">Edited</span>}
                          {f.bbox_json && <span className="tabular-nums">Page {f.page_number}</span>}
                          {f.confidence > 0 ? <Confidence value={f.confidence} /> : <span>Not found</span>}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          id={`in-${f.id}`}
                          value={editing[f.id] ?? ""}
                          placeholder="Not present in document"
                          onFocus={() => selectField(f)}
                          onChange={(e) =>
                            setEditing((prev) => ({
                              ...prev,
                              [f.id]: e.target.value,
                            }))
                          }
                          className="field flex-1 min-w-0 !text-[14px]"
                        />
                        <button
                          type="submit"
                          title={dirty ? "Save correction" : "Confirm this value"}
                          aria-label={`${dirty ? "Save" : "Confirm"} ${f.field_label}`}
                          onClick={(e) => e.stopPropagation()}
                          className={`btn ${dirty ? "btn-primary" : "btn-secondary btn-icon"}`}
                        >
                          {dirty ? "Save" : <Check className="w-3.5 h-3.5 text-muted" />}
                        </button>
                      </div>
                      {f.normalized_value && f.normalized_value !== f.field_value && (
                        <div className="mt-1.5 text-[12px] text-muted">
                          Stored as <span className="font-mono-data">{f.normalized_value}</span>
                        </div>
                      )}
                    </form>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 max-h-[640px] overflow-y-auto font-mono-data text-[12.5px] whitespace-pre-wrap break-words leading-[1.7] text-ink-soft">
                {doc.ocr_text || "No text extracted."}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
