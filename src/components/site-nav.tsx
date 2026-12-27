"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CarrowLogo } from "@/components/logo";

const LINKS = [
  { href: "#engine", label: "Engine" },
  { href: "#compare", label: "Compare" },
  { href: "#security", label: "Security" },
];

/** Floating pill that tightens and gains contrast once the page moves under it. */
export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="sticky top-3 sm:top-4 z-30 px-3 sm:px-4">
      <div
        className={`mx-auto h-[54px] pl-4 sm:pl-5 pr-2 rounded-full border backdrop-blur-xl backdrop-saturate-150 flex items-center justify-between gap-3 transition-[max-width,background-color,border-color,box-shadow] duration-500 ease-out-quint ${
          scrolled
            ? "max-w-[720px] bg-white/85 border-black/[0.09] shadow-float"
            : "max-w-[1080px] bg-white/60 border-black/[0.05]"
        }`}
      >
        <Link href="/" className="inline-flex shrink-0 rounded-md" aria-label="Carrow home">
          <CarrowLogo size={22} />
        </Link>

        <nav className="hidden md:flex items-center" aria-label="Main">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="px-3.5 py-1.5 rounded-full text-[13.5px] font-medium text-muted hover:text-ink hover:bg-black/[0.035] transition-colors"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1 shrink-0">
          <Link
            href="/login"
            className="px-3 py-2 rounded-full text-[13.5px] font-medium text-muted hover:text-ink transition-colors"
          >
            Sign in
          </Link>
          <Link href="/signup" className="btn btn-primary h-[38px]">
            Open workspace
          </Link>
        </div>
      </div>
    </header>
  );
}
