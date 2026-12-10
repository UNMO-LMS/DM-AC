import type { SVGProps } from "react";

/**
 * Animated "no image" placeholder (draws frame -> mountain line -> sun).
 * Used where an item has no photo or the photo fails to load.
 */
export function ImageIcon({ size = 24, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...props}
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path strokeDasharray="66" strokeDashoffset="66" strokeWidth="2" d="M3 14v-9h18v14h-18v-5">
          <animate fill="freeze" attributeName="stroke-dashoffset" dur="0.6s" values="66;0" />
        </path>
        <path strokeDasharray="26" strokeDashoffset="26" strokeWidth="2" d="M3 16l4 -3l3 2l6 -5l5 4">
          <animate fill="freeze" attributeName="stroke-dashoffset" begin="0.6s" dur="0.4s" to="0" />
        </path>
      </g>
      <circle cx="7.5" cy="9.5" r="1.5" fill="currentColor" opacity="0">
        <animate fill="freeze" attributeName="opacity" begin="1s" dur="0.2s" to="1" />
      </circle>
    </svg>
  );
}