import Link from "next/link";
import { ArrowRight, Lock, Check, ShieldCheck } from "lucide-react";
import { CarrowLogo } from "@/components/logo";
import { LandingInteractiveDemo } from "@/components/landing-interactive-demo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#141413]">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-[#F7F6F2]/90 backdrop-blur border-b border-[#E5E3DC]">
        <div className="max-w-[1140px] mx-auto px-6 h-15 flex items-center justify-between">
          <Link href="/" className="focus:outline-none">
            <CarrowLogo size={24} />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-[13px] text-[#57534E]">
            <a href="#lifecycle" className="hover:text-[#141413] transition-colors">
              How it works
            </a>
            <a href="#why" className="hover:text-[#141413] transition-colors">
              Why Carrow
            </a>
            <a href="#security" className="hover:text-[#141413] transition-colors">
              Trust &amp; Security
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="px-3 py-1.5 text-[13px] font-medium text-[#57534E] hover:text-[#141413] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="px-4 py-1.5 rounded-lg bg-[#141413] text-white text-[13px] font-medium hover:bg-stone-800 transition-colors"
            >
              Open workspace
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-[1140px] mx-auto px-6 pt-18 sm:pt-24 pb-16">
        <div className="max-w-[780px]">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#E5E3DC] bg-white text-[12px] text-[#57534E] mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0F5132]" />
            Correspondence Execution Platform · Built for Commercial Property Operations
          </div>

          <h1 className="font-display text-[44px] sm:text-[62px] leading-[1.03] font-medium tracking-[-0.025em] text-[#141413]">
            Every document becomes a case.{" "}
            <span className="italic text-[#0F5132]">
              Every case gets closed — with proof.
            </span>
          </h1>

          <p className="mt-6 text-[17px] sm:text-[18px] leading-[1.6] text-[#57534E] max-w-[610px]">
            Incoming mail, expired vendor COIs, municipal citations, lease addenda,
            and revised invoices shouldn&apos;t live in scattered inboxes. Carrow
            extracts source-cited facts, chases missing documents with zero-login
            links, and enforces human sign-off before closure.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#141413] text-white text-[14px] font-medium hover:bg-stone-800 transition-colors"
            >
              Start free workspace
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#D4D1C7] bg-white text-[#141413] text-[14px] font-medium hover:bg-[#FAFAF9] transition-colors"
            >
              Try Property Management demo
            </Link>
          </div>
        </div>

        {/* Interactive 4-Step Live Case Showcase */}
        <div id="lifecycle" className="mt-14">
          <LandingInteractiveDemo />
        </div>
      </section>

      {/* Architectural 3-Column Pillars (Hairline Editorial Grid) */}
      <section className="border-t border-[#E5E3DC] bg-white">
        <div className="max-w-[1140px] mx-auto px-6 py-20">
          <div className="max-w-[580px] mb-12">
            <div className="text-[11.5px] font-semibold uppercase tracking-widest text-[#0F5132] mb-2">
              Simple on the surface. Powerful underneath.
            </div>
            <h2 className="font-display text-[32px] sm:text-[40px] leading-[1.1] font-medium tracking-[-0.02em] text-[#141413]">
              OCR stops at text. Carrow finishes the work.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 border-t border-[#E5E3DC] divide-y md:divide-y-0 md:divide-x divide-[#E5E3DC]">
            {[
              {
                num: "01",
                title: "Source-cited facts, never blind AI",
                body: "Every extracted amount, deadline, and reference number highlights directly on the original scan. Conflicting values across documents are flagged before anyone approves payment.",
              },
              {
                num: "02",
                title: "Zero-login, zero-fee external links",
                body: "Stop losing weeks to vendor compliance portals that frustrate local contractors. Send one expiring TaskLink—vendors upload their COI or W-9 from any phone in 30 seconds.",
              },
              {
                num: "03",
                title: "Server-enforced closure & audit proof",
                body: "Suspicious override attempts are quarantined automatically. Cases cannot close while approvals are pending, and every completed case exports a hash-chained evidence dossier.",
              },
            ].map((p) => (
              <div key={p.num} className="py-7 md:px-7 first:md:pl-0 last:md:pr-0">
                <div className="font-mono-data text-[12px] text-[#78716C] mb-3">
                  {p.num}
                </div>
                <h3 className="text-[16px] font-semibold text-[#141413] tracking-[-0.01em]">
                  {p.title}
                </h3>
                <p className="mt-2.5 text-[14px] leading-[1.65] text-[#57534E]">
                  {p.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest Comparison */}
      <section id="why" className="border-t border-[#E5E3DC] bg-[#F7F6F2]">
        <div className="max-w-[1140px] mx-auto px-6 py-20">
          <div className="max-w-[560px] mb-10">
            <h2 className="font-display text-[30px] sm:text-[36px] leading-[1.12] font-medium tracking-[-0.02em]">
              Built for the gap between your PMS, your inbox, and your vendors.
            </h2>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E5E3DC] bg-white">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#FAFAF9] border-b border-[#E5E3DC] text-[#57534E]">
                <tr>
                  <th className="py-3.5 px-5 font-medium">Operational Capability</th>
                  <th className="py-3.5 px-4 font-medium">Vendor Portals (VendorShield / NetVendor)</th>
                  <th className="py-3.5 px-4 font-medium">OCR / IDP APIs</th>
                  <th className="py-3.5 px-5 font-semibold text-[#0F5132]">Carrow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3DC]">
                {[
                  ["Handles COIs, municipal notices, leases & AP in one place", "Vendor COIs only", "Extraction only", "Yes — unified case engine"],
                  ["Zero-login, zero-fee vendor & tenant uploads", "Portal login / vendor fees", "No", "Native TaskLinks"],
                  ["Cross-document contradiction detection", "No", "No", "Automatic on linked docs"],
                  ["Server-enforced approval & quarantine gates", "Rigid auto-reject", "No", "Human-in-the-loop gates"],
                  ["Exportable hash-chained completion proof", "No", "No", "Verifiable SHA-256 trail"],
                  ["Time to deploy for mid-market teams", "Weeks of onboarding", "DIY engineering", "Minutes via Workflow Packs"],
                ].map(([cap, a, b, c]) => (
                  <tr key={cap}>
                    <td className="py-3.5 px-5 font-medium text-[#141413]">{cap}</td>
                    <td className="py-3.5 px-4 text-[#78716C]">{a}</td>
                    <td className="py-3.5 px-4 text-[#78716C]">{b}</td>
                    <td className="py-3.5 px-5 font-medium text-[#141413]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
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

      {/* Transparent Security & Readiness */}
      <section id="security" className="border-t border-[#E5E3DC] bg-white">
        <div className="max-w-[1140px] mx-auto px-6 py-16 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-[660px] space-y-2.5">
            <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[#0F5132]">
              <Lock className="w-3.5 h-3.5" />
              Engineering Trust &amp; Transparency
            </div>
            <p className="text-[14.5px] leading-[1.65] text-[#57534E]">
              Carrow runs local-first extraction by default (zero silent cloud AI egress),
              PostgreSQL Row-Level Security on a non-superuser role, private tenant-scoped
              S3 storage, signed sessions, and a verifiable SHA-256 audit chain. Carrow is
              currently <strong className="text-[#141413]">pre-SOC 2 Type II</strong>—built
              for controlled shadow pilots with clear data-handling controls.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/login"
              className="px-4 py-2.5 rounded-lg border border-[#D4D1C7] bg-white text-[#141413] text-[13.5px] font-medium hover:bg-[#FAFAF9] transition-colors"
            >
              Sign in to demo
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#141413] text-white text-[13.5px] font-medium hover:bg-stone-800 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Create workspace
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5E3DC] bg-[#F7F6F2]">
        <div className="max-w-[1140px] mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#78716C]">
          <CarrowLogo size={18} />
          <span>Every document becomes a case. Every case gets closed — with proof.</span>
        </div>
      </footer>
    </div>
  );
}
