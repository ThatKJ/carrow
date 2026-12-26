import type { Metadata } from "next";
import { Inter, DM_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Carrow — Correspondence Execution Platform",
  description:
    "Every document becomes a case. Every case gets closed — with proof. Built for commercial property management and correspondence-heavy operations.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${dmMono.variable}`}>
      <body className="font-sans bg-white text-[#030712] selection:bg-[#EBF3FA] selection:text-[#030712]">
        {children}
      </body>
    </html>
  );
}
