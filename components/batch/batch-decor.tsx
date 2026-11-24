import React from "react";

export function ProviderPanelArcs({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1000 84"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="panel-arc-left" x1="0" y1="10" x2="420" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7ba4ff" stopOpacity="0" />
          <stop offset="0.7" stopColor="#9ec0ff" stopOpacity="0.38" />
          <stop offset="1" stopColor="#dbe9ff" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id="panel-arc-right" x1="1000" y1="10" x2="580" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7ba4ff" stopOpacity="0" />
          <stop offset="0.7" stopColor="#9ec0ff" stopOpacity="0.38" />
          <stop offset="1" stopColor="#dbe9ff" stopOpacity="0.72" />
        </linearGradient>
      </defs>
      <path d="M120 14 C250 38, 340 50, 415 48" stroke="url(#panel-arc-left)" strokeWidth="1" />
      <path d="M165 4 C275 30, 350 42, 415 40" stroke="url(#panel-arc-left)" strokeWidth="0.9" />
      <path d="M880 14 C750 38, 660 50, 585 48" stroke="url(#panel-arc-right)" strokeWidth="1" />
      <path d="M835 4 C725 30, 650 42, 585 40" stroke="url(#panel-arc-right)" strokeWidth="0.9" />
    </svg>
  );
}

export function VegentWingMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M54 11L10 31L28 33L16 46L34 39L24 53L54 11Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SettledSparkline({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 240 42"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M4 34 C24 31, 34 23, 52 24 C70 25, 82 32, 98 30 C115 28, 125 19, 142 19 C159 19, 170 27, 188 22 C204 18, 218 8, 236 5"
        stroke="rgba(229, 240, 255, 0.92)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PreventedSparkline({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 240 42"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="prevented-area" x1="0" y1="4" x2="0" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2664ff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#2664ff" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path
        d="M4 34 C22 33, 35 28, 52 28 C70 28, 82 34, 98 32 C114 30, 126 19, 144 20 C162 21, 174 28, 192 22 C208 17, 222 10, 236 6 L236 42 L4 42 Z"
        fill="url(#prevented-area)"
      />
      <path
        d="M4 34 C22 33, 35 28, 52 28 C70 28, 82 34, 98 32 C114 30, 126 19, 144 20 C162 21, 174 28, 192 22 C208 17, 222 10, 236 6"
        stroke="#1654f6"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
