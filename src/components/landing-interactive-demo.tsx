"use client";

import React, { useState } from "react";
import {
  FileText,
  AlertTriangle,
  Link2,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";

const STAGES = [
  {
    id: "intake",
    step: "01",
    label: "Mail Arrives",
    summary: "Scan, PDF, or email becomes a structured case in seconds.",
    caseNum: "CRW-2026-0003",
    status: "In review",
    statusCls: "bg-amber-50 text-amber-800 border-amber-200",
    docTitle: "Northwind Mechanical — Emergency HVAC Invoice",
    docMeta: "Building B, Suite 204 · Reference INV-90481",
    highlights: [
      { label: "Amount", value: "$4,680.50", note: "Page 1 · 94% conf", tone: "normal" },
      { label: "Due Date", value: "Jan 15, 2027", note: "Page 1 · 96% conf", tone: "normal" },
      { label: "Category", value: "Invoice / Payment", note: "Routed to Accounting", tone: "normal" },
    ],
    rightTitle: "What Carrow detected",
    rightBody:
      "Every extracted fact links directly back to its exact highlight on the original scan—no blind AI guesses.",
  },
  {
    id: "conflict",
    step: "02",
    label: "Conflict Caught",
    summary: "Cross-document check flags a revised statement mismatch.",
    caseNum: "CRW-2026-0003",
    status: "Conflict detected",
    statusCls: "bg-rose-50 text-rose-800 border-rose-200",
    docTitle: "Revised Statement Attached to INV-90481",
    docMeta: "2 linked documents · Cross-document check active",
    highlights: [
      { label: "Original Invoice", value: "$4,680.50", note: "02_invoice_table.png", tone: "normal" },
      { label: "Revised Statement", value: "$5,180.50", note: "+$500.00 discrepancy", tone: "conflict" },
      { label: "Next Action", value: "Reconcile before approval", note: "Blocks accidental overpayment", tone: "conflict" },
    ],
    rightTitle: "Why this matters",
    rightBody:
      "Carrow compares amounts, deadlines, and reference numbers across every document in the case and warns your team before payment.",
  },
  {
    id: "tasklink",
    step: "03",
    label: "Zero-Login TaskLink",
    summary: "Chase missing COIs or signed addenda—zero vendor portal fees.",
    caseNum: "CRW-2026-0002",
    status: "Waiting on sender",
    statusCls: "bg-violet-50 text-violet-800 border-violet-200",
    docTitle: "Expired Certificate of Insurance — Suite 410",
    docMeta: "One-time expiring upload link · No account required",
    highlights: [
      { label: "Requested", value: "Updated ACORD 25 ($2M GL)", note: "Additional Insured required", tone: "violet" },
      { label: "Vendor Friction", value: "Zero login · Zero fee", note: "Works on any phone browser", tone: "normal" },
      { label: "Security", value: "Single-submission lock", note: "Auto-expires in 7 days", tone: "normal" },
    ],
    rightTitle: "Contractors actually respond",
    rightBody:
      "Unlike rigid compliance portals that charge local plumbers and electricians fees, Carrow sends one clean link that lands straight in the case.",
  },
  {
    id: "proof",
    step: "04",
    label: "Closed with Proof",
    summary: "Server-enforced approval gate and tamper-evident receipt.",
    caseNum: "CRW-2026-0004",
    status: "Closed with proof",
    statusCls: "bg-emerald-50 text-emerald-800 border-emerald-200",
    docTitle: "Bayside Tech Park — Suite 800 Parking Addendum",
    docMeta: "Approved by Maya Chen (VP Ops) · Audit chain verified",
    highlights: [
      { label: "Approval Gate", value: "Signed off by VP Ops", note: "Enforced server-side", tone: "emerald" },
      { label: "Audit Trail", value: "SHA-256 Hash-Chained", note: "Exportable JSON dossier", tone: "emerald" },
      { label: "SLA Status", value: "Completed on time", note: "Full provenance preserved", tone: "normal" },
    ],
    rightTitle: "Defensible record for owners & auditors",
    rightBody:
      "Cases cannot be closed while approvals or security holds remain open. Every closed case exports a complete, verifiable evidence packet.",
  },
] as const;

export function LandingInteractiveDemo() {
  const [activeIdx, setActiveIdx] = useState(0);
  const stage = STAGES[activeIdx];

  return (
    <div className="rounded-2xl border border-[#E5E3DC] bg-white shadow-[0_20px_60px_-30px_rgba(20,20,19,0.16)] overflow-hidden">
      {/* Stage Switcher Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-[#E5E3DC] bg-[#F7F6F2]/70">
        {STAGES.map((s, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`px-4 py-3.5 text-left transition-colors cursor-pointer border-b-2 ${
                active
                  ? "bg-white border-[#0F5132] text-[#141413]"
                  : "border-transparent text-[#57534E] hover:text-[#141413] hover:bg-white/60"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono-data text-[11px] text-[#78716C]">
                  {s.step}
                </span>
                <span className="text-[13px] font-semibold">{s.label}</span>
              </div>
              <div className="text-[11.5px] text-[#78716C] mt-0.5 line-clamp-1 hidden sm:block">
                {s.summary}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Stage Body */}
      <div
        key={stage.id}
        className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#E5E3DC] animate-subtle"
      >
        {/* Left: Structured Case Snapshot */}
        <div className="md:col-span-7 p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#57534E]" />
              <span className="font-mono-data text-[12px] text-[#57534E]">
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
            <div className="text-[17px] font-semibold text-[#141413] tracking-[-0.015em]">
              {stage.docTitle}
            </div>
            <div className="text-[12.5px] text-[#78716C] mt-0.5">{stage.docMeta}</div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5 pt-1">
            {stage.highlights.map((h) => (
              <div
                key={h.label}
                className={`p-3 rounded-xl border ${
                  h.tone === "conflict"
                    ? "border-rose-200 bg-rose-50/50"
                    : h.tone === "violet"
                      ? "border-violet-200 bg-violet-50/50"
                      : h.tone === "emerald"
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-[#E5E3DC] bg-[#FAFAF9]"
                }`}
              >
                <div className="text-[11px] text-[#78716C]">{h.label}</div>
                <div className="text-[13.5px] font-semibold text-[#141413] mt-0.5 font-mono-data">
                  {h.value}
                </div>
                <div className="text-[11px] text-[#57534E] mt-1">{h.note}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Plain-English Outcome */}
        <div className="md:col-span-5 p-6 sm:p-7 bg-[#FAFAF9] flex flex-col justify-between gap-5">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5132]">
              {stage.id === "conflict" ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              ) : stage.id === "tasklink" ? (
                <Link2 className="w-3.5 h-3.5 text-violet-700" />
              ) : stage.id === "proof" ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#0F5132]" />
              )}
              <span>{stage.rightTitle}</span>
            </div>
            <p className="text-[14px] leading-[1.65] text-[#57534E]">
              {stage.rightBody}
            </p>
          </div>

          <div className="pt-4 border-t border-[#E5E3DC] flex items-center justify-between text-[11.5px] text-[#78716C]">
            <span>Synthetic Property Management Demo</span>
            <span className="font-mono-data">Step {stage.step} / 04</span>
          </div>
        </div>
      </div>
    </div>
  );
}
