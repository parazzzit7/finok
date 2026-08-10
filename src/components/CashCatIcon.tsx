import type { SVGProps } from "react";

/** FinOK mascot used exclusively as the assistant section icon. */
export function CashCatIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M5.2 10.1 5.8 4.8l4.1 2.5h4.2l4.1-2.5.6 5.3v4.6a6.6 6.6 0 0 1-13.6 0v-4.6Z" />
      <path d="M9.1 14.2h.01M14.9 14.2h.01M10.1 17.2c1.1.8 2.7.8 3.8 0" />
    </svg>
  );
}
