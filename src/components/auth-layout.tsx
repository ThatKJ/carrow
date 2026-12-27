import React from "react";
import Link from "next/link";
import { CarrowLogo } from "@/components/logo";
import { EvidenceSheet } from "@/components/evidence-sheet";

/** Form on the left; on wide screens, the product's own subject on the right. */
export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-white">
      <div className="flex flex-col px-5 sm:px-10 py-6 sm:py-8">
        <Link href="/" className="inline-flex self-start rounded-md" aria-label="Carrow home">
          <CarrowLogo size={26} />
        </Link>
        <main className="flex-1 flex items-center justify-center py-12">
          <div className="w-full max-w-[372px]">
            <h1 className="font-display text-[34px] leading-[1.05] font-semibold">{title}</h1>
            <p className="mt-2.5 text-[15px] leading-[1.55] text-muted">{description}</p>
            {children}
            <p className="mt-8 text-[13.5px] text-muted">{footer}</p>
          </div>
        </main>
      </div>

      <div className="hidden lg:flex relative overflow-hidden bg-surface border-l border-line flex-col px-14 xl:px-20 pt-[13vh]">
        <p className="font-display text-[34px] leading-[1.1] font-semibold max-w-[460px]">
          Every document becomes a case. Every case gets closed — with proof.
        </p>
        <div className="mt-12 flex-1 min-h-0">
          <EvidenceSheet marks={["reference", "due", "amount"]} className="w-full max-w-[560px]" />
        </div>
        <p className="absolute bottom-0 inset-x-0 px-14 xl:px-20 py-4 bg-surface border-t border-line text-[12.5px] text-muted">
          Synthetic invoice from the Harborline demo.
        </p>
      </div>
    </div>
  );
}
