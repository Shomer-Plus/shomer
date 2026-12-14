import React from "react";

export function ShomerLogo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="shomerRim" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="50%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="shomerBody" x1="20" y1="4" x2="20" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#181C1A" />
          <stop offset="100%" stopColor="#060807" />
        </linearGradient>
      </defs>
      <path
        d="M20 3L6.5 8.5V19.4C6.5 28 12.2 34.8 20 37.2C27.8 34.8 33.5 28 33.5 19.4V8.5L20 3Z"
        fill="url(#shomerBody)"
        stroke="url(#shomerRim)"
        strokeWidth="1.75"
      />
      <path
        d="M20 8.5L11.5 12V19.2C11.5 24.8 15.2 29.4 20 31.2C24.8 29.4 28.5 24.8 28.5 19.2V12L20 8.5Z"
        fill="#10B981"
        fillOpacity="0.14"
        stroke="#34D399"
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      <path
        d="M15.4 19.8L18.6 23L25 16.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
