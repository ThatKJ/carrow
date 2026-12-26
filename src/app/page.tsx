import Link from "next/link";
import { ArrowRight, Lock, Check, ShieldCheck } from "lucide-react";
import { CarrowLogo } from "@/components/logo";
import { LandingInteractiveDemo } from "@/components/landing-interactive-demo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#030712] relative overflow-x-clip">
      {/* Subtle Voice OS Technical Sky Halo (pure white canvas, restrained top atmosphere) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[920px] h-[420px] rounded-full bg-[radial-gradient(ellipse_at_top,rgba(143,176,210,0.18)_0%,rgba(255,255,255,0)_70%)]"
      />

      {/* Floating Translucent Pill Navbar */}
      <header className="sticky top-4 z-30 px-4">
        <div className="max-w-[860px] mx-auto px-4 sm:px-5 h-13 rounded-full bg-white/80 backdrop-blur-xl border border-black/[0.08] shadow-[0_8px_30px_rgba(3,7,18,0.05)] flex items-center justify-between gap-4">
          <Link href="/" className="focus:outline-none shrink-0">
            <CarrowLogo size={22} />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#6B7280]">
            <a href="#engine" className="hover:text-[#030712] transition-colors">
              Engine
            </a>
            <a href="#compare" className="hover:text-[#030712] transition-colors">
              Compare
            </a>
            <a href="#security" className="hover:text-[#030712] transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login"
              className="px-3 py-1.5 text-[13px] font-medium text-[#6B7280] hover:text-[#030712] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="px-4 py-1.5 rounded-full bg-[#000000] text-white text-[13px] font-medium hover:bg-[#171C33] transition-colors"
            >
              Open workspace
            </Link>
          </div>
        </div>
      </header>

      {/* Hero — Stark, Centered, Swiss-Modernist */}
      <section className="relative max-w-[1080px] mx-auto px-6 pt-16 sm:pt-24 pb-20">
        <div className="max-w-[780px] mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-black/[0.08] bg-white/90 text-[#171C33] mb-7">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8FB0D2]" />
            <span className="font-mono-data text-[11px] uppercase tracking-[0.08em]">
              Carrow Engine · Commercial Property Ops
            </span>
          </div>

          <h1 className="font-display text-[44px] sm:text-[66px] lg:text-[74px] leading-[0.98] font-semibold tracking-[-0.045em] text-[#030712]">
            Every document becomes a case.{" "}
            <span className="text-[#6B7280]">Every case gets closed.</span>
          </h1>

          <p className="mt-6 text-[16.5px] sm:text-[18.5px] leading-[1.6] text-[#171C33]/75 max-w-[560px] mx-auto">
            Drop an expired COI, municipal citation, lease addendum, or revised invoice.
            Carrow extracts cited facts, chases missing files with zero-login links, and
            locks closure behind verifiable proof.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#000000] text-white text-[14px] font-medium hover:bg-[#171C33] transition-colors shadow-[0_10px_28px_-10px_rgba(3,7,18,0.45)]"
            >
              Start free workspace
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-black/[0.12] bg-white text-[#030712] text-[14px] font-medium hover:bg-[#F8FAFC] transition-colors"
            >
              Try live property demo
            </Link>
          </div>
        </div>

        {/* Interactive Dynamic Notch + Product Window */}
        <div id="engine" className="mt-14 sm:mt-16">
          <LandingInteractiveDemo />
        </div>
      </section>

      {/* Swiss Bento Pillars — Clean, Stark, Zero Noise */}
      <section className="border-t border-[#E5E7EB] bg-white">
        <div className="max-w-[1080px] mx-auto px-6 py-22">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="max-w-[560px]">
              <div className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#6B7280] mb-2.5">
                01 / EXECUTION LAYER
              </div>
              <h2 className="font-display text-[32px] sm:text-[42px] leading-[1.06] font-semibold text-[#030712]">
                OCR stops at text. Carrow finishes the work.
              </h2>
            </div>
            <p className="text-[14.5px] text-[#6B7280] max-w-[340px]">
              Built for teams drowning in PDFs, scans, and vendor follow-ups across
              dozens of properties.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                tag: "01 / EVIDENCE",
                title: "Source-cited facts, never blind AI",
                body: "Every extracted amount, date, and reference pins directly to the original scan. Conflicting values across linked documents are flagged before anyone approves payment.",
              },
              {
                tag: "02 / TASKLINK",
                title: "Zero-login, zero-fee external links",
                body: "Stop losing weeks to compliance portals that charge local contractors. Send one expiring link—vendors upload their COI or W-9 from any phone in 30 seconds.",
              },
              {
                tag: "03 / PROOF",
                title: "Server-enforced closure & audit trail",
                body: "Suspicious override attempts are quarantined automatically. Cases cannot close while approvals are pending, and every sealed case exports a SHA-256 evidence dossier.",
              },
            ].map((p) => (
              <div
                key={p.tag}
                className="p-6 sm:p-7 rounded-[20px] border border-[#E5E7EB] bg-white interactive-lift flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#6B7280] mb-4">
                    {p.tag}
                  </div>
                  <h3 className="text-[18px] font-semibold text-[#030712] tracking-[-0.02em] leading-snug">
                    {p.title}
                  </h3>
                  <p className="mt-3 text-[14px] leading-[1.65] text-[#171C33]/75">
                    {p.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest Comparison Table */}
      <section id="compare" className="border-t border-[#E5E7EB] bg-[#F8FAFC]/60">
        <div className="max-w-[1080px] mx-auto px-6 py-22">
          <div className="max-w-[600px] mb-10">
            <div className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#6B7280] mb-2.5">
              02 / COMPARISON
            </div>
            <h2 className="font-display text-[30px] sm:text-[38px] leading-[1.08] font-semibold text-[#030712]">
              Built for the gap between your PMS, your inbox, and your vendors.
            </h2>
          </div>

          <div className="overflow-x-auto rounded-[20px] border border-[#E5E7EB] bg-white shadow-[0_12px_40px_-24px_rgba(3,7,18,0.08)]">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="py-4 px-5 font-mono-data text-[11px] uppercase tracking-wider font-medium">
                    Capability
                  </th>
                  <th className="py-4 px-4 font-mono-data text-[11px] uppercase tracking-wider font-medium">
                    Vendor Portals
                  </th>
                  <th className="py-4 px-4 font-mono-data text-[11px] uppercase tracking-wider font-medium">
                    OCR / IDP APIs
                  </th>
                  <th className="py-4 px-5 font-mono-data text-[11px] uppercase tracking-wider font-semibold text-[#030712] bg-[#EBF3FA]/50">
                    Carrow
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {[
                  [
                    "COIs, municipal notices, leases & AP in one place",
                    "Vendor COIs only",
                    "Extraction only",
                    "Unified case engine",
                  ],
                  [
                    "Zero-login, zero-fee vendor & tenant uploads",
                    "Portal login / fees",
                    "No",
                    "Native TaskLinks",
                  ],
                  [
                    "Cross-document contradiction detection",
                    "No",
                    "No",
                    "Automatic on linked docs",
                  ],
                  [
                    "Server-enforced approval & quarantine gates",
                    "Rigid auto-reject",
                    "No",
                    "Human-in-the-loop gates",
                  ],
                  [
                    "Exportable hash-chained completion proof",
                    "No",
                    "No",
                    "Verifiable SHA-256 trail",
                  ],
                  [
                    "Deployment time for mid-market teams",
                    "Weeks of onboarding",
                    "DIY engineering",
                    "Minutes via Workflow Packs",
                  ],
                ].map(([cap, a, b, c]) => (
                  <tr key={cap}>
                    <td className="py-3.5 px-5 font-medium text-[#030712]">{cap}</td>
                    <td className="py-3.5 px-4 text-[#6B7280]">{a}</td>
                    <td className="py-3.5 px-4 text-[#6B7280]">{b}</td>
                    <td className="py-3.5 px-5 font-medium text-[#030712] bg-[#EBF3FA]/35">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[#030712] shrink-0" />
                        {c}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* High-Contrast Obsidian Security & Readiness Block */}
      <section id="security" className="bg-white py-20 px-6">
        <div className="max-w-[1080px] mx-auto rounded-[28px] bg-[#030712] text-white p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 shadow-[0_30px_80px_-28px_rgba(3,7,18,0.45)]">
          <div className="max-w-[640px] space-y-3.5">
            <div className="inline-flex items-center gap-2 font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#8FB0D2]">
              <Lock className="w-3.5 h-3.5" />
              03 / ENGINEERING TRUST &amp; SECURITY
            </div>
            <h2 className="font-display text-[26px] sm:text-[34px] leading-[1.1] font-semibold text-white">
              Local-first extraction. Database-enforced isolation.
            </h2>
            <p className="text-[14.5px] leading-[1.65] text-white/70">
              Carrow runs local OCR by default (zero silent cloud AI egress), PostgreSQL 17
              Row-Level Security on a non-superuser role, private tenant-scoped S3 storage,
              signed sessions, and a verifiable SHA-256 audit chain. Carrow is currently{" "}
              <strong className="text-white">pre-SOC 2 Type II</strong>—engineered for
              controlled shadow pilots with transparent data-handling controls.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-full border border-white/15 bg-white/5 text-white text-[13.5px] font-medium hover:bg-white/10 transition-colors"
            >
              Sign in to demo
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#030712] text-[13.5px] font-medium hover:bg-[#EBF3FA] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Create workspace
            </Link>
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="max-w-[1080px] mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#6B7280]">
          <CarrowLogo size={18} />
          <span className="font-mono-data text-[11.5px]">
            Every document becomes a case. Every case gets closed — with proof.
          </span>
        </div>
      </footer>
    </div>
  );
}
