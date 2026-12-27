import React from "react";

export function CarrowLogo({
  size = 24,
  withWordmark = true,
  inverted = false,
}: {
  size?: number;
  withWordmark?: boolean;
  inverted?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          width="28"
          height="28"
          rx="7"
          fill={inverted ? "#FFFFFF" : "#030712"}
        />
        <path
          d="M8.5 9.5L13 14L8.5 18.5"
          stroke={inverted ? "#030712" : "#FFFFFF"}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.45"
        />
        <path
          d="M14 9.5L18.5 14L14 18.5"
          stroke={inverted ? "#030712" : "#FFFFFF"}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {withWordmark && (
        <span
          className={`text-[15px] leading-none font-semibold tracking-[-0.03em] ${
            inverted ? "text-white" : "text-ink"
          }`}
        >
          Carrow
        </span>
      )}
    </span>
  );
}
