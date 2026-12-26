"use client";

import React, { useState } from "react";
import {
  FileText,
  AlertTriangle,
  Link2,
  CheckCircle2,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";

const STAGES = [
  {
    id: "intake",
    step: "01",
    shortLabel: "Intake",
    label: "Mail Arrives",
    notchTag: "INGESTED · CRW-2026-0003",
    summary: "Scan, PDF, or email becomes a structured case in seconds.",
    caseNum: "CRW-2026-0003",
    status: "In review",
    statusCls: "bg-[#F8FAFC] text-[#171C33] border-[#E5E7EB]",
    dotCls: "bg-[#8FB0D2]",
    docTitle: "Northwind Mechanical — Emergency HVAC Invoice",
    docMeta: "Building B, Suite 204 · Reference INV-90481",
    highlights: [
      { label: "Amount", value: "$4,680.50", note: "Page 1 · 94% conf", tone: "normal" },
      { label: "Due Date", value: "Jan 15, 2027", note: "Page 1 · 96% conf", tone: "normal" },
      { label: "Routing", value: "Accounting", note: "Invoice / Payment", tone: "normal" },
    ],
    rightLabel: "SOURCE-CITED EXTRACTION",
    rightTitle: "Facts pinned to the scan",
    rightBody:
      "Every extracted amount, deadline, and reference links straight to its source highlight. Zero blind AI guesses.",
  },
  {
    id: "conflict",
    step: "02",
    shortLabel: "Conflict",
    label: "Conflict Caught",
    notchTag: "FLAGGED · +$500.00 MISMATCH",
    summary: "Cross-document check flags a revised statement mismatch.",
    caseNum: "CRW-2026-0003",
    status: "Conflict detected",
    statusCls: "bg-rose-50 text-rose-700 border-rose-200/80",
    dotCls: "bg-rose-400",
    docTitle: "Revised Statement Attached to INV-90481",
    docMeta: "2 linked documents · Cross-document check active",
    highlights: [
      { label: "Original Invoice", value: "$4,680.50", note: "02_invoice_table.png", tone: "normal" },
      { label: "Revised Statement", value: "$5,180.50", note: "+$500.00 discrepancy", tone: "conflict" },
      { label: "Gate Status", value: "Hold payment", note: "Requires reconciliation", tone: "conflict" },
    ],
    rightLabel: "CROSS-DOCUMENT CHECK",
    rightTitle: "Caught before approval",
    rightBody:
      "Carrow compares amounts, dates, and references across every file in the case and halts accidental overpayments.",
  },
  {
    id: "tasklink",
    step: "03",
    shortLabel: "TaskLink",
    label: "Zero-Login Link",
    notchTag: "WAITING · EXPIRING LINK ACTIVE",
    summary: "Chase missing COIs or addenda—zero vendor portal fees.",
    caseNum: "CRW-2026-0002",
    status: "Waiting on sender",
    statusCls: "bg-[#EBF3FA] text-[#171C33] border-[#8FB0D2]/50",
    dotCls: "bg-[#8FB0D2]",
    docTitle: "Expired Certificate of Insurance — Suite 410",
    docMeta: "One-time upload link · No vendor account or fee",
    highlights: [
      { label: "Requested", value: "ACORD 25 ($2M GL)", note: "Additional Insured", tone: "sky" },
      { label: "Vendor Friction", value: "Zero login", note: "30s mobile upload", tone: "normal" },
      { label: "Link Guard", value: "Single-use lock", note: "Auto-expires in 7d", tone: "normal" },
    ],
    rightLabel: "EXTERNAL COLLECTION",
    rightTitle: "Contractors actually respond",
    rightBody:
      "Skip compliance portals that charge local vendors fees. Send one clean link that drops the file directly into the case.",
  },
  {
    id: "proof",
    step: "04",
    shortLabel: "Proof",
    label: "Closed with Proof",
    notchTag: "SEALED · SHA-256 VERIFIED",
    summary: "Server-enforced sign-off and tamper-evident receipt.",
    caseNum: "CRW-2026-0004",
    status: "Closed with proof",
    statusCls: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
    dotCls: "bg-emerald-400",
    docTitle: "Bayside Tech Park — Suite 800 Parking Addendum",
    docMeta: "Approved by Maya Chen (VP Ops) · Chain intact",
    highlights: [
      { label: "Approval Gate", value: "VP Ops signed", note: "Enforced server-side", tone: "emerald" },
      { label: "Audit Trail", value: "SHA-256 Chain", note: "Exportable JSON", tone: "emerald" },
      { label: "SLA Status", value: "On time", note: "Full provenance", tone: "normal" },
    ],
    rightLabel: "VERIFIED CLOSURE",
    rightTitle: "Defensible record on export",
    rightBody:
      "Cases cannot close while approvals or security holds remain open. Every sealed case exports a verifiable evidence packet.",
  },
] as const;

export function LandingInteractiveDemo() {
  const [activeIdx, setActiveIdx] = useState(0);
  const stage = STAGES[activeIdx];

  return (
    <div className="space-y-4">
      {/* Voice OS Dynamic Notch / Live System Command Pill */}
      <div className="flex justify-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-3.5 py-2 rounded-full bg-[#030712] text-white shadow-[0_18px_45px_-12px_rgba(3,7,18,0.42)] border border-white/10">
          <div className="flex items-center gap-2 pl-1 pr-2 sm:border-r sm:border-white/15">
            <span className={`w-2 h-2 rounded-full animate-notch-dot ${stage.dotCls}`} />
            <span className="font-mono-data text-[11px] tracking-[0.04em] text-white/90">
              {stage.notchTag}
            </span>
          </div>

          <div className="flex items-center gap-1" role="tablist" aria-label="Case lifecycle stages">
            {STAGES.map((s, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveIdx(idx)}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-white text-[#030712] shadow-xs"
                      : "text-white/65 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <span className="font-mono-data text-[10px] opacity-60 mr-1 hidden sm:inline">
                    {s.step}
                  </span>
                  {s.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Crisp Pure-White Swiss Product Frame */}
      <div className="rounded-[24px] border border-black/[0.08] bg-white shadow-[0_30px_90px_-30px_rgba(3,7,18,0.12)] overflow-hidden">
        {/* Minimal macOS-style Window Bar */}
        <div className="px-5 py-3 border-b border-[#E5E7EB] bg-[#F8FAFC]/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-black/10" />
            <span className="w-2.5 h-2.5 rounded-full bg-black/10" />
            <span className="w-2.5 h-2.5 rounded-full bg-black/10" />
            <span className="ml-2 font-mono-data text-[11px] text-[#6B7280] hidden sm:inline">
              carrow.app / cases / {stage.caseNum.toLowerCase()}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono-data text-[10.5px] text-[#6B7280] uppercase tracking-wider">
              Stage {stage.step} of 04
            </span>
          </div>
        </div>

        {/* Interactive Stage Body */}
        <div
          key={stage.id}
          className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#E5E7EB] animate-subtle"
        >
          {/* Left: Structured Case Snapshot */}
          <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#6B7280]" />
                <span className="font-mono-data text-[12px] text-[#171C33]">
                  {stage.caseNum}
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11.5px] font-medium ${stage.statusCls}`}
              >
                {stage.status}
              </span>
            </div>

            <div>
              <div className="text-[19px] sm:text-[21px] font-semibold text-[#030712] tracking-[-0.025em]">
                {stage.docTitle}
              </div>
              <div className="text-[13px] text-[#6B7280] mt-1">{stage.docMeta}</div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 pt-1">
              {stage.highlights.map((h) => (
                <div
                  key={h.label}
                  className={`p-3.5 rounded-2xl border transition-colors ${
                    h.tone === "conflict"
                      ? "border-rose-200 bg-rose-50/50"
                      : h.tone === "sky"
                        ? "border-[#8FB0D2]/60 bg-[#EBF3FA]/50"
                        : h.tone === "emerald"
                          ? "border-emerald-200 bg-emerald-50/50"
                          : "border-[#E5E7EB] bg-[#F8FAFC]/70"
                  }`}
                >
                  <div className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#6B7280]">
                    {h.label}
                  </div>
                  <div className="text-[14px] font-semibold text-[#030712] mt-1 font-mono-data">
                    {h.value}
                  </div>
                  <div className="text-[11.5px] text-[#6B7280] mt-1">{h.note}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Crisp Execution Explanation */}
          <div className="md:col-span-5 p-6 sm:p-8 bg-[#F8FAFC]/60 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 font-mono-data text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#171C33]">
                {stage.id === "conflict" ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                ) : stage.id === "tasklink" ? (
                  <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
                ) : stage.id === "proof" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#030712]" />
                )}
                <span>{stage.rightLabel}</span>
              </div>
              <div className="text-[17px] font-semibold text-[#030712] tracking-[-0.02em]">
                {stage.rightTitle}
              </div>
              <p className="text-[14px] leading-[1.65] text-[#171C33]/75">
                {stage.rightBody}
              </p>
            </div>

            <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-[11.5px] text-[#6B7280]">
              <span className="font-mono-data">Harborline Synthetic Demo</span>
              <button
                type="button"
                onClick={() => setActiveIdx((activeIdx + 1) % STAGES.length)}
                className="inline-flex items-center gap-1 font-medium text-[#030712] hover:opacity-70 transition-opacity cursor-pointer"
              >
                Next step
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
