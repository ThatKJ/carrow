import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Carrow — Correspondence Execution Platform",
  description:
    "Every document becomes a structured case. Every case gets carried to completion — with pixel-level evidence, zero-login TaskLinks, human approval gates, and a hash-chained audit ledger.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans bg-white text-zinc-950 selection:bg-blue-100 selection:text-blue-950">
        {children}
      </body>
    </html>
  );
}
