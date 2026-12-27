import React from "react";

export type EvidenceKey = "reference" | "due" | "amount";

/**
 * Faithful HTML rendering of the synthetic Northwind invoice used in the
 * Harborline demo (tests/corpus/02_invoice_table.png and its revised
 * statement, 17_followup_conflict_inv.png). Type scales with the sheet via
 * container units, so it reads as one scanned page at any size.
 */
export function EvidenceSheet({
  revised = false,
  marks = [],
  active = null,
  tone = "evidence",
  onMark,
  className = "",
}: {
  revised?: boolean;
  marks?: readonly EvidenceKey[];
  active?: EvidenceKey | null;
  tone?: "evidence" | "conflict";
  onMark?: (key: EvidenceKey | null) => void;
  className?: string;
}) {
  const mark = (key: EvidenceKey, text: string) => {
    const at = marks.indexOf(key);
    if (at === -1) return text;
    return (
      <span
        className="evidence-mark evidence-mark-tight animate-mark inline-block leading-[1.2]"
        style={{ animationDelay: `${220 + at * 130}ms` }}
        data-active={active === key}
        data-tone={tone}
        onMouseEnter={onMark ? () => onMark(key) : undefined}
        onMouseLeave={onMark ? () => onMark(null) : undefined}
      >
        {text}
      </span>
    );
  };

  return (
    <div
      role="img"
      aria-label={
        revised
          ? "Scan of the revised Northwind statement showing a total due of $5,180.50"
          : "Scan of the Northwind Mechanical invoice INV-90481 showing a total due of $4,680.50"
      }
      className={`[container-type:inline-size] bg-white border border-black/[0.09] rounded-[3px] shadow-float ${className}`}
    >
      <div
        className="px-[7cqw] pt-[7cqw] pb-[6cqw] text-[2.95cqw] leading-[1.75] text-[#1c1c1e]"
        style={{ fontFamily: "Helvetica, Arial, sans-serif" }}
      >
        <div className="text-[3.7cqw] leading-[1.25] font-bold pb-[2.4cqw] border-b border-black/30">
          NORTHWIND MECHANICAL SERVICES{revised && " - REVISED STATEMENT"}
        </div>
        <div className="mt-[3.6cqw]">
          <div>Date: {revised ? "2026-12-25" : "2026-12-15"}</div>
          <div>From: billing@northwind-mech.example</div>
          <div>Invoice #: {mark("reference", "INV-90481")}</div>
          <div>Due Date: {mark("due", "2027-01-15")}</div>
        </div>
        <div className="mt-[2.8cqw]">
          {revised ? (
            <div>Updated payment request reflecting after-hours surcharge.</div>
          ) : (
            <>
              <div>Bill To: Northshore Property Management</div>
              <div>Payment request for completed Building B emergency service.</div>
            </>
          )}
        </div>
        <div className="mt-[2.8cqw]">
          Total Due: {mark("amount", revised ? "$5,180.50" : "$4,680.50")}
        </div>
        {!revised && (
          <div className="mt-[4cqw] border border-black/15 text-[2.45cqw]">
            <div className="grid grid-cols-[1fr_12cqw_20cqw] px-[2cqw] py-[0.5cqw] bg-[#f1f1f3] font-bold border-b border-black/15">
              <span>Description</span>
              <span>Qty</span>
              <span>Amount</span>
            </div>
            {[
              ["Rooftop Compressor Replacement", "1", "$3,400.00"],
              ["A2L R-454B Refrigerant Charge", "2", "$880.50"],
              ["Emergency Call-Out Labor", "4", "$400.00"],
            ].map((r) => (
              <div
                key={r[0]}
                className="grid grid-cols-[1fr_12cqw_20cqw] px-[2cqw] py-[0.45cqw] border-b border-black/10 last:border-b-0"
              >
                {r.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
