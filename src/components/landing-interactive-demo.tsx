"use client";

import React, { useRef, useState } from "react";
import { ArrowRight, Check, FileCheck2, Link2, Lock, Pause, ShieldCheck } from "lucide-react";
import { EvidenceSheet, type EvidenceKey } from "@/components/evidence-sheet";

const STAGES = [
  {
    id: "intake",
    step: "01",
    label: "Intake",
    notch: "Document read",
    dot: "bg-steel",
    caseNum: "CRW-2026-0003",
    status: "In review",
    title: "Northwind Mechanical — Emergency HVAC Invoice",
    heading: "Facts pinned to the scan",
    body: "Every extracted amount, deadline, and reference links straight to its source highlight. Zero blind AI guesses.",
  },
  {
    id: "conflict",
    step: "02",
    label: "Conflict",
    notch: "+$500.00 mismatch",
    dot: "bg-rose-500",
    caseNum: "CRW-2026-0003",
    status: "Conflict detected",
    title: "Revised statement attached to INV-90481",
    heading: "Caught before approval",
    body: "Carrow compares amounts, dates, and references across every file in the case and halts accidental overpayments.",
  },
  {
    id: "tasklink",
    step: "03",
    label: "TaskLink",
    notch: "Waiting on sender",
    dot: "bg-steel",
    caseNum: "CRW-2026-0002",
    status: "Waiting on sender",
    title: "Expired Certificate of Insurance — Suite 410",
    heading: "Contractors actually respond",
    body: "Skip compliance portals that charge local vendors fees. Send one clean link that drops the file directly into the case.",
  },
  {
    id: "proof",
    step: "04",
    label: "Proof",
    notch: "Case sealed",
    dot: "bg-emerald-400",
    caseNum: "CRW-2026-0004",
    status: "Closed with proof",
    title: "Bayside Tech Park — Suite 800 Parking Addendum",
    heading: "Defensible record on export",
    body: "Cases cannot close while approvals or security holds remain open. Every sealed case exports a verifiable evidence packet.",
  },
] as const;

type StageId = (typeof STAGES)[number]["id"];

const FACTS: ReadonlyArray<{ key: EvidenceKey; label: string; value: string; conf: string }> = [
  { key: "reference", label: "Reference", value: "INV-90481", conf: "94%" },
  { key: "due", label: "Due date", value: "Jan 15, 2027", conf: "96%" },
  { key: "amount", label: "Amount", value: "$4,680.50", conf: "94%" },
];

/**
 * A real four-link chain over synthetic events. Each hash is
 * SHA-256(previous | sequence | action | actor), so the visitor's browser can
 * recompute it with Web Crypto and get the same answer.
 */
const CHAIN = [
  { action: "document.processed", label: "Addendum read", actor: "David Patel", hash: "b7d8c08585d61efbd39af169c7f57eb320b6c351ae7cc3793c1a41d5f5db629c" },
  { action: "approval.requested", label: "Approval requested", actor: "Carrow workflow", hash: "401db8e9250fdbb48f275f84069aa470a053e04d6ed0ba4af66e4c5b77494762" },
  { action: "approval.approved", label: "Approved by VP Ops", actor: "Maya Chen", hash: "72600115f3205a01003a88a81167b46065c653cbd7fc4d694caa62a25397671d" },
  { action: "case.closed", label: "Case sealed", actor: "Maya Chen", hash: "e2786c21217062c9b35ef2223188da6bc20745b70d6124cfad6c37db16adde83" },
] as const;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function LandingInteractiveDemo() {
  const [idx, setIdx] = useState(0);
  const [activeFact, setActiveFact] = useState<EvidenceKey | null>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const stage = STAGES[idx];
  const next = STAGES[(idx + 1) % STAGES.length];

  function select(i: number, focus = false) {
    const n = (i + STAGES.length) % STAGES.length;
    setIdx(n);
    setActiveFact(null);
    if (focus) tabs.current[n]?.focus();
  }

  return (
    <div className="relative">
      {/* Obsidian notch: names what just happened and drives the stages */}
      <div className="absolute inset-x-0 top-0 z-10 -translate-y-1/2 flex justify-center px-3">
        <div className="notch flex items-center p-[5px] rounded-full">
          <div
            className="hidden sm:flex items-center gap-2.5 w-[186px] pl-4 overflow-hidden"
            aria-live="polite"
          >
            <span
              className={`w-[7px] h-[7px] rounded-full shrink-0 transition-colors duration-300 ${stage.dot}`}
            />
            <span
              key={stage.id}
              className="font-mono-data text-[12px] text-white/90 whitespace-nowrap animate-roll"
            >
              {stage.notch}
            </span>
          </div>
          <div
            role="tablist"
            aria-label="Case lifecycle stages"
            className="relative grid grid-cols-4"
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") select(idx + 1, true);
              else if (e.key === "ArrowLeft") select(idx - 1, true);
            }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-1/4 rounded-full bg-white transition-transform duration-500 ease-spring"
              style={{ transform: `translateX(${idx * 100}%)` }}
            />
            {STAGES.map((s, i) => (
              <button
                key={s.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`stage-tab-${s.id}`}
                aria-selected={i === idx}
                aria-controls="stage-panel"
                tabIndex={i === idx ? 0 : -1}
                onClick={() => select(i)}
                className={`relative h-9 w-[79px] sm:w-[98px] rounded-full text-[13px] font-medium transition-colors duration-300 focus-visible:outline-steel ${
                  i === idx ? "text-ink" : "text-white/70 hover:text-white"
                }`}
              >
                <span className="hidden sm:inline font-mono-data text-[11px] opacity-60 mr-1.5">
                  {s.step}
                </span>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product frame */}
      <div className="rounded-[var(--radius-frame)] border border-black/[0.09] bg-white shadow-frame overflow-hidden">
        <div className="h-9 md:h-14 px-5 sm:px-6 border-b border-line flex items-center justify-between gap-3 text-[12.5px] text-muted">
          <span className="hidden md:inline">Harborline Commercial Properties</span>
          <span className="hidden md:inline">Synthetic demo data</span>
        </div>

        <div
          id="stage-panel"
          role="tabpanel"
          aria-labelledby={`stage-tab-${stage.id}`}
          className="grid md:grid-cols-[1.12fr_1fr] md:min-h-[500px]"
        >
          <div className="relative bg-surface border-b md:border-b-0 md:border-r border-line overflow-hidden h-[330px] sm:h-[400px] md:h-auto">
            <div key={stage.id} className="absolute inset-0">
              <StageArtifact id={stage.id} activeFact={activeFact} onFact={setActiveFact} />
            </div>
          </div>

          <div key={stage.id} className="p-5 sm:p-8 flex flex-col animate-subtle">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono-data text-[12px] text-muted">
                {stage.caseNum}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-soft">
                <span className={`w-1.5 h-1.5 rounded-full ${stage.dot}`} />
                {stage.status}
              </span>
            </div>
            <div className="mt-2.5 text-[20px] sm:text-[22px] leading-[1.2] font-semibold tracking-[-0.03em] text-balance">
              {stage.title}
            </div>

            <div className="mt-6 flex-1">
              <StageDetail id={stage.id} activeFact={activeFact} onFact={setActiveFact} />
            </div>

            <div className="mt-7 pt-5 border-t border-line">
              <div className="text-[14.5px] font-semibold tracking-[-0.015em]">
                {stage.heading}
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.6] text-muted">{stage.body}</p>
              <button
                type="button"
                onClick={() => select(idx + 1)}
                className="group mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-medium rounded"
              >
                {idx === STAGES.length - 1 ? "Start again at" : "Next:"} {next.label}
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 ease-spring group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StageArtifact({
  id,
  activeFact,
  onFact,
}: {
  id: StageId;
  activeFact: EvidenceKey | null;
  onFact: (k: EvidenceKey | null) => void;
}) {
  if (id === "intake") {
    return (
      <div className="h-full flex justify-center pt-9 md:pt-12 px-6">
        <EvidenceSheet
          marks={["reference", "due", "amount"]}
          active={activeFact}
          onMark={onFact}
          className="w-full max-w-[440px] h-[620px] animate-settle"
        />
      </div>
    );
  }

  if (id === "conflict") {
    return (
      <div className="relative h-full max-w-[540px] mx-auto">
        <EvidenceSheet
          marks={["amount"]}
          tone="conflict"
          className="absolute left-[5%] top-[34px] md:top-[44px] w-[66%] h-[520px] animate-settle"
        />
        <div
          className="absolute right-[5%] top-[150px] sm:top-[190px] md:top-[222px] w-[66%] animate-settle"
          style={{ animationDelay: "110ms" }}
        >
          <EvidenceSheet revised marks={["amount"]} tone="conflict" className="h-[420px]" />
        </div>
      </div>
    );
  }

  if (id === "tasklink") {
    return (
      <div className="h-full flex justify-center pt-8 md:pt-11">
        <div className="w-[264px] h-[560px] rounded-[38px] bg-ink p-[7px] shadow-frame animate-settle">
          <div className="h-full rounded-[31px] bg-white px-[18px] pt-4 text-ink">
            <div className="flex items-center justify-between text-[10.5px] text-muted">
              <span className="font-medium text-ink-soft">Harborline Commercial</span>
              <span className="inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" /> No login
              </span>
            </div>
            <div className="mt-3 text-[17px] leading-[1.18] font-semibold tracking-[-0.03em]">
              Upload Renewed Certificate of Insurance — Suite 410
            </div>
            <ul className="mt-3.5 space-y-2 text-[11.5px] leading-[1.4] text-ink-soft">
              {["Updated ACORD 25 ($2M GL)", "Additional Insured Endorsement"].map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="mt-[2px] w-3 h-3 rounded-full border border-line-strong shrink-0" />
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-2xl border border-dashed border-steel bg-steel-soft/60 p-3">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="w-5 h-5 shrink-0" strokeWidth={1.6} />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium truncate">acord-25-suite-410.pdf</div>
                  <div className="text-[10.5px] text-muted">Ready to send</div>
                </div>
              </div>
              <div className="mt-2.5 h-[3px] rounded-full bg-white overflow-hidden">
                <div
                  className="h-full bg-ink rounded-full animate-grow"
                  style={{ animationDelay: "480ms", animationDuration: "1.1s" }}
                />
              </div>
            </div>
            <div className="mt-3.5 h-10 rounded-full bg-black text-white text-[12.5px] font-medium grid place-items-center">
              Send securely
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <ProofChain />;
}

function ProofChain() {
  const [checked, setChecked] = useState(0);
  const [state, setState] = useState<"idle" | "running" | "ok" | "failed" | "unsupported">("idle");

  async function verify() {
    if (!globalThis.crypto?.subtle) {
      setState("unsupported");
      return;
    }
    setState("running");
    setChecked(0);
    let prev = "GENESIS";
    for (let i = 0; i < CHAIN.length; i++) {
      const e = CHAIN[i];
      const actual = await sha256Hex([prev, i + 1, e.action, e.actor].join("|"));
      await new Promise((r) => setTimeout(r, 170));
      if (actual !== e.hash) {
        setState("failed");
        return;
      }
      prev = actual;
      setChecked(i + 1);
    }
    setState("ok");
  }

  return (
    <div className="h-full flex flex-col justify-center px-6 sm:px-10">
      <ol className="w-full max-w-[430px] mx-auto">
        {CHAIN.map((e, i) => {
          const done = i < checked;
          const last = i === CHAIN.length - 1;
          return (
            <li
              key={e.action}
              className="relative flex gap-4 pb-5 sm:pb-6 last:pb-0 animate-subtle"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              {!last && (
                <span className="absolute left-[11px] top-6 bottom-0 w-px bg-line-strong" aria-hidden="true">
                  <span
                    className="block w-full bg-ink origin-top transition-transform duration-300 h-full"
                    style={{ transform: `scaleY(${i < checked - 1 ? 1 : 0})` }}
                  />
                </span>
              )}
              <span
                className={`relative w-[23px] h-[23px] shrink-0 rounded-full border grid place-items-center font-mono-data text-[11px] transition-colors duration-300 ${
                  done ? "bg-ink border-ink text-white" : "bg-white border-line-strong text-muted"
                }`}
              >
                {done ? <Check className="w-3 h-3" strokeWidth={2.6} /> : i + 1}
              </span>
              <div className="min-w-0 flex-1 -mt-px">
                <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                  <span className="font-medium">{e.label}</span>
                  <span className="text-[12.5px] text-muted whitespace-nowrap">{e.actor}</span>
                </div>
                <div className="mt-0.5 font-mono-data text-[11.5px] text-muted truncate">
                  {e.hash.slice(0, 32)}…
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="w-full max-w-[430px] mx-auto mt-5 sm:mt-7 pl-[39px] flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <button
          type="button"
          onClick={verify}
          disabled={state === "running"}
          className="btn btn-secondary btn-sm"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {state === "ok" ? "Verify again" : "Verify this chain"}
        </button>
        <span className="text-[12.5px] text-muted" role="status">
          {state === "running" && `Hashing link ${Math.min(checked + 1, CHAIN.length)} of ${CHAIN.length}`}
          {state === "ok" && "Recomputed in your browser. All 4 match."}
          {state === "failed" && "A link does not match."}
          {state === "unsupported" && "Open over HTTPS to run this check."}
        </span>
      </div>
    </div>
  );
}

function StageDetail({
  id,
  activeFact,
  onFact,
}: {
  id: StageId;
  activeFact: EvidenceKey | null;
  onFact: (k: EvidenceKey | null) => void;
}) {
  if (id === "intake") {
    return (
      <div className="-mx-3" onMouseLeave={() => onFact(null)}>
        {FACTS.map((f) => (
          <button
            key={f.key}
            type="button"
            onMouseEnter={() => onFact(f.key)}
            onFocus={() => onFact(f.key)}
            onBlur={() => onFact(null)}
            onClick={() => onFact(f.key)}
            className={`w-full px-3 py-3 rounded-xl grid grid-cols-[84px_1fr_auto] items-baseline gap-3 text-left transition-colors ${
              activeFact === f.key ? "bg-steel-soft" : ""
            }`}
          >
            <span className="text-[13px] text-muted">{f.label}</span>
            <span className="text-[16px] font-medium tracking-[-0.015em] tabular-nums">{f.value}</span>
            <span className="font-mono-data text-[11.5px] text-muted">Page 1, {f.conf}</span>
          </button>
        ))}
      </div>
    );
  }

  if (id === "conflict") {
    return (
      <div>
        <dl className="text-[14px] tabular-nums">
          <div className="flex items-baseline justify-between gap-3 py-2.5">
            <dt className="text-muted">Original invoice</dt>
            <dd className="text-[16px] font-medium">$4,680.50</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-2.5 border-t border-line">
            <dt className="text-muted">Revised statement</dt>
            <dd className="text-[16px] font-medium">$5,180.50</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 pt-3 border-t border-ink">
            <dt className="font-medium">Unexplained difference</dt>
            <dd className="text-[24px] font-semibold tracking-[-0.03em] text-rose-700">+$500.00</dd>
          </div>
        </dl>
        <div className="mt-5 inline-flex items-center gap-2 h-8 px-3 rounded-full bg-rose-50 text-rose-800 text-[12.5px] font-medium">
          <Pause className="w-3.5 h-3.5" /> Payment held until reconciled
        </div>
      </div>
    );
  }

  if (id === "tasklink") {
    return (
      <div>
        <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-line bg-surface">
          <Link2 className="w-4 h-4 text-muted shrink-0" />
          <span className="font-mono-data text-[13px] truncate flex-1">/t/Y9mF5O…h0ZU</span>
          <span className="text-[12.5px] text-muted whitespace-nowrap">7 days left</span>
        </div>
        <dl className="mt-3 text-[14px]">
          {[
            ["Requested", "ACORD 25, $2M general liability"],
            ["Vendor needs", "No account, no fee"],
            ["After upload", "Link locks itself"],
          ].map(([k, v], i) => (
            <div
              key={k}
              className={`flex items-baseline justify-between gap-4 py-2.5 ${i ? "border-t border-line" : ""}`}
            >
              <dt className="text-muted whitespace-nowrap">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  return (
    <dl className="text-[14px]">
      {[
        ["Approval gate", "VP Ops signed"],
        ["Security holds", "None open"],
        ["Audit trail", "SHA-256 chain"],
        ["Export", "Evidence packet, JSON"],
      ].map(([k, v], i) => (
        <div
          key={k}
          className={`flex items-center justify-between gap-4 py-2.5 ${i ? "border-t border-line" : ""}`}
        >
          <dt className="text-muted">{k}</dt>
          <dd className="inline-flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-emerald-700" strokeWidth={2.4} />
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}
