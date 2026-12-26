import Link from "next/link";
import {
  ArrowRight,
  FileCheck2,
  Link2,
  ShieldAlert,
  Lock,
  ScanText,
  CheckCircle2,
} from "lucide-react";
import { CarrowLogo } from "@/components/logo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-zinc-950">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-zinc-200/80">
        <div className="max-w-[1160px] mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/">
            <CarrowLogo size={24} />
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-[13px] text-zinc-600">
            <a href="#workflow" className="hover:text-zinc-950 transition-colors">
              Workflow
            </a>
            <a href="#security" className="hover:text-zinc-950 transition-colors">
              Security
            </a>
            <a href="#comparison" className="hover:text-zinc-950 transition-colors">
              Why Carrow
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="px-3 py-1.5 text-[13px] font-medium text-zinc-700 hover:text-zinc-950 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[13px] font-medium hover:bg-zinc-800 transition-colors"
            >
              Open workspace
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-[1160px] mx-auto px-6 pt-20 pb-16">
        <div className="max-w-[720px]">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-zinc-200 bg-zinc-50 text-[12px] text-zinc-600 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            Correspondence Execution Platform · Local-first OCR + Case Engine
          </div>
          <h1 className="text-[42px] md:text-[56px] leading-[1.05] font-semibold tracking-[-0.035em] text-zinc-950">
            Every document becomes a case. Every case gets closed.
          </h1>
          <p className="mt-5 text-[17px] leading-[1.6] text-zinc-600 max-w-[600px]">
            Carrow turns messy PDFs, scans, notices, invoices, and handwritten
            paperwork into linked cases — grounds every extracted field to the
            original scan, chases missing proof via zero-login TaskLinks, and
            gates consequential actions behind human approval.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-zinc-950 text-white text-[14px] font-medium hover:bg-zinc-800 transition-colors"
            >
              Start free workspace
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-zinc-200 bg-white text-zinc-800 text-[14px] font-medium hover:bg-zinc-50 transition-colors"
            >
              Explore synthetic demo
            </Link>
          </div>
          <p className="mt-3 text-[12px] text-zinc-500 font-mono-data">
            Demo runs 100% locally with synthetic correspondence. No cloud keys required.
          </p>
        </div>

        {/* Crisp Product Preview Frame */}
        <div className="mt-14 rounded-xl border border-zinc-200 bg-zinc-50 p-2 shadow-sm">
          <div className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
            <div className="h-9 px-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between text-[11px] font-mono-data text-zinc-500">
              <span>CRW-2026-0002 · Insurance Claim — Northshore Properties</span>
              <span className="text-emerald-700">Evidence grounded · 3/4 fields verified</span>
            </div>
            <div className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-zinc-200">
              <div className="md:col-span-7 p-6 bg-zinc-50/40">
                <div className="rounded-md border border-zinc-200 bg-white p-5 space-y-3 text-[12px] text-zinc-700">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-semibold text-zinc-950">NORTHSHORE PROPERTIES LLC</div>
                      <div className="text-zinc-500">Commercial Claims Desk</div>
                    </div>
                    <div className="px-2 py-0.5 border border-blue-500 bg-blue-50 text-blue-800 font-mono-data text-[11px] rounded">
                      Ref: CLM-88412
                    </div>
                  </div>
                  <div className="pt-2 border-t border-zinc-100 leading-relaxed">
                    Submitting formal water-damage claim for Building B, Suite 204.
                    Estimated remediation total{" "}
                    <span className="px-1.5 py-0.5 rounded border border-blue-500 bg-blue-50 text-blue-900 font-mono-data">
                      USD 14,850.00
                    </span>
                    . Response requested before{" "}
                    <span className="px-1.5 py-0.5 rounded border border-amber-500 bg-amber-50 text-amber-900 font-mono-data">
                      2027-01-12
                    </span>
                    .
                  </div>
                  <div className="pt-2 text-[11px] text-zinc-400 font-mono-data">
                    page 1 · tesseract TSV bounding-box overlay active
                  </div>
                </div>
              </div>
              <div className="md:col-span-5 p-5 space-y-3">
                <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  Next deterministic actions
                </div>
                <div className="flex items-start gap-2.5 text-[13px] p-2.5 rounded-md border border-zinc-200">
                  <ScanText className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-zinc-900">Fields grounded to scan</div>
                    <div className="text-[12px] text-zinc-500">Low-confidence values pause for review.</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-[13px] p-2.5 rounded-md border border-violet-200 bg-violet-50/50">
                  <Link2 className="w-4 h-4 text-violet-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-zinc-900">TaskLink sent to claimant</div>
                    <div className="text-[12px] text-zinc-600">Zero-login upload for missing photos & signature.</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 text-[13px] p-2.5 rounded-md border border-emerald-200 bg-emerald-50/40">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-zinc-900">Approval & SHA-256 receipt</div>
                    <div className="text-[12px] text-zinc-600">Every reply gated; hash-chained audit trail.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-t border-zinc-200 bg-zinc-50/60">
        <div className="max-w-[1160px] mx-auto px-6 py-20">
          <div className="max-w-[540px] mb-12">
            <h2 className="text-[28px] font-semibold tracking-[-0.025em]">
              Extraction is a commodity. Closing the case isn&apos;t.
            </h2>
            <p className="mt-2.5 text-[15px] text-zinc-600">
              OCR APIs stop at JSON. Enterprise mailrooms take months to deploy.
              Carrow runs the entire correspondence lifecycle in one focused workspace.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                icon: FileCheck2,
                title: "1. Ground every field",
                body: "Upload PDFs, images, or batch scans — or POST to /api/ingest. Every extracted reference, date, and amount maps directly to its page and pixel bounding box.",
              },
              {
                icon: Link2,
                title: "2. Chase outsiders with TaskLinks",
                body: "Missing a signature or supporting photo? Send one expiring, zero-login URL. External uploads land straight inside the parent case timeline.",
              },
              {
                icon: ShieldAlert,
                title: "3. Quarantine & approve",
                body: "Documents are treated as untrusted data. Prompt-injection payloads trigger quarantine; outbound responses always pause for human approval.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-5 rounded-lg border border-zinc-200 bg-white"
                >
                  <Icon className="w-5 h-5 text-zinc-900 mb-3" strokeWidth={1.7} />
                  <h3 className="text-[15px] font-semibold text-zinc-950">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-[1.6] text-zinc-600">
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section id="comparison" className="max-w-[1160px] mx-auto px-6 py-20">
        <h2 className="text-[24px] font-semibold tracking-[-0.025em] mb-6">
          Where Carrow sits
        </h2>
        <div className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th className="py-3 px-4 font-medium">Capability</th>
                <th className="py-3 px-4 font-medium">OCR / IDP APIs</th>
                <th className="py-3 px-4 font-medium">Legacy Mailroom / ECM</th>
                <th className="py-3 px-4 font-semibold text-zinc-950">Carrow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {[
                ["Pixel-grounded field extraction", "Usually", "Varies", "Built-in TSV bbox"],
                ["Linked multi-document cases", "No", "Complex add-on", "Native"],
                ["Zero-login external TaskLinks", "No", "No", "Native"],
                ["Prompt-injection quarantine", "Rare", "No", "Deterministic gate"],
                ["SHA-256 hash-chained audit ledger", "No", "Proprietary", "Verifiable in UI"],
                ["Setup time for mid-market ops", "DIY code", "3–12 months", "Minutes"],
              ].map(([cap, a, b, c]) => (
                <tr key={cap}>
                  <td className="py-3 px-4 font-medium text-zinc-900">{cap}</td>
                  <td className="py-3 px-4 text-zinc-500">{a}</td>
                  <td className="py-3 px-4 text-zinc-500">{b}</td>
                  <td className="py-3 px-4 font-medium text-zinc-950">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Security Honesty */}
      <section id="security" className="border-t border-zinc-200 bg-zinc-50/60">
        <div className="max-w-[1160px] mx-auto px-6 py-14 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-[640px]">
            <div className="inline-flex items-center gap-2 text-[12px] font-medium text-zinc-700 mb-2">
              <Lock className="w-3.5 h-3.5" />
              Security & Compliance Honesty
            </div>
            <p className="text-[14px] leading-[1.6] text-zinc-600">
              Carrow implements tenant isolation, <code className="font-mono-data text-[12px]">scrypt</code>{" "}
              password hashing, signed <code className="font-mono-data text-[12px]">HttpOnly</code>{" "}
              sessions, hashed TaskLink tokens, untrusted-document scanning, and a
              verifiable SHA-256 audit chain. Carrow is currently{" "}
              <strong className="text-zinc-900">pre-SOC 2 Type II</strong> — use synthetic
              data for demos and controlled pilots only.
            </p>
          </div>
          <Link
            href="/signup"
            className="shrink-0 px-4 py-2 rounded-md bg-zinc-950 text-white text-[13px] font-medium hover:bg-zinc-800 transition-colors"
          >
            Launch workspace
          </Link>
        </div>
      </section>

      <footer className="border-t border-zinc-200 py-8 px-6 text-[12px] text-zinc-500">
        <div className="max-w-[1160px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <CarrowLogo size={18} />
          <span>Synthetic demo environment · No external cloud egress by default · Dec 2026</span>
        </div>
      </footer>
    </div>
  );
}
