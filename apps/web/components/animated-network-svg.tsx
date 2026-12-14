"use client";

import React from "react";
import { motion } from "framer-motion";
import { useLocale } from "@/lib/i18n/context";

export function AnimatedNetworkSvg() {
  const { t, locale } = useLocale();

  return (
    <div className="bento-surface relative overflow-hidden rounded-3xl p-6 sm:p-8">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-emerald-500/12 blur-[80px]" />

      <div className="relative z-10 mb-5 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34D399]" />
            <span>{t.howItWorks.legendAllowed}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-orange-400 shadow-[0_0_10px_#FB923C]" />
            <span>{t.howItWorks.legendBlocked}</span>
          </div>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-zinc-300">
          {t.howItWorks.legendZeroCloud}
        </span>
      </div>

      <svg
        viewBox="0 0 820 260"
        style={{ direction: "ltr" }}
        className="relative z-10 h-auto w-full"
        role="img"
        aria-label={
          locale === "he"
            ? "תרשים סינון מקומי על המכשיר"
            : "On-device local filtering diagram"
        }
      >
        <defs>
          <linearGradient id="beamSafe" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#34D399" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="beamBlock" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#FB923C" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="coreShield" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16221D" />
            <stop offset="100%" stopColor="#070B09" />
          </linearGradient>
          <filter id="glowEmerald" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glowAmber" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* On-Device Boundary Container */}
        <rect
          x="16"
          y="18"
          width="510"
          height="224"
          rx="20"
          fill="#060807"
          stroke="rgba(16, 185, 129, 0.28)"
          strokeDasharray="5 5"
          strokeWidth="1.2"
        />
        <text
          x="36"
          y="42"
          textAnchor="start"
          style={{ direction: "ltr", unicodeBidi: "plaintext" }}
          fill="#34D399"
          fontSize="11"
          fontWeight="600"
          fontFamily="var(--font-mono)"
          letterSpacing="0.06em"
        >
          LOCAL BOUNDARY • 127.0.0.1:53
        </text>

        {/* Left Node: Device */}
        <g transform="translate(42, 84)">
          <rect
            width="130"
            height="92"
            rx="16"
            fill="#0D0F12"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1.2"
          />
          <rect
            x="33"
            y="18"
            width="64"
            height="40"
            rx="6"
            fill="#14181D"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
          />
          <line
            x1="24"
            y1="65"
            x2="106"
            y2="65"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <text
            x="65"
            y="82"
            textAnchor="middle"
            fill="#E2E6EC"
            fontSize="11"
            fontWeight="600"
          >
            {locale === "he" ? "המכשיר שלך" : "Your Device"}
          </text>
        </g>

        {/* Fiber Optic Lines: Safe */}
        <path
          d="M 172 114 L 352 114"
          stroke="url(#beamSafe)"
          strokeWidth="2"
          fill="none"
        />
        <path
          d="M 468 114 L 644 114"
          stroke="url(#beamSafe)"
          strokeWidth="2"
          fill="none"
        />

        {/* Fiber Optic Lines: Blocked */}
        <path
          d="M 172 152 L 350 152"
          stroke="url(#beamBlock)"
          strokeWidth="2"
          strokeDasharray="4 4"
          fill="none"
        />
        <path
          d="M 350 152 C 322 178, 304 206, 266 212"
          stroke="#FB923C"
          strokeOpacity="0.6"
          strokeWidth="1.8"
          strokeDasharray="3 4"
          fill="none"
        />

        {/* Glowing Safe Pulses */}
        <motion.circle
          r="4.5"
          fill="#34D399"
          filter="url(#glowEmerald)"
          initial={{ cx: 176, cy: 114, opacity: 0 }}
          animate={{ cx: [176, 410, 642], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.circle
          r="3.5"
          fill="#A7F3D0"
          filter="url(#glowEmerald)"
          initial={{ cx: 176, cy: 114, opacity: 0 }}
          animate={{ cx: [176, 410, 642], opacity: [0, 1, 1, 0] }}
          transition={{
            duration: 2.5,
            delay: 1.25,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

        {/* Glowing Blocked Pulse */}
        <motion.circle
          r="4.5"
          fill="#FB923C"
          filter="url(#glowAmber)"
          initial={{ cx: 176, cy: 152, opacity: 0 }}
          animate={{
            cx: [176, 344, 308, 266],
            cy: [152, 152, 192, 212],
            opacity: [0, 1, 1, 0],
          }}
          transition={{
            duration: 2.3,
            repeat: Infinity,
            ease: "easeInOut",
            repeatDelay: 0.4,
          }}
        />

        {/* Center Node: Shomer Rust Core */}
        <g transform="translate(352, 68)">
          <motion.circle
            cx="58"
            cy="60"
            r="56"
            fill="none"
            stroke="#10B981"
            strokeOpacity="0.25"
            strokeWidth="1.5"
            animate={{ scale: [0.96, 1.08, 0.96], opacity: [0.35, 0.08, 0.35] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "58px 60px" }}
          />
          <path
            d="M58 10L14 27V58C14 86 33 108 58 115C83 108 102 86 102 58V27L58 10Z"
            fill="url(#coreShield)"
            stroke="#10B981"
            strokeWidth="1.8"
          />
          <path
            d="M44 62L54 72L74 50"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="58"
            y="140"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            SHOMER CORE (RUST)
          </text>
        </g>

        {/* Blocked Pill */}
        <g transform="translate(182, 198)">
          <rect
            width="92"
            height="24"
            rx="12"
            fill="rgba(249, 115, 22, 0.14)"
            stroke="rgba(249, 115, 22, 0.35)"
            strokeWidth="1"
          />
          <text
            x="46"
            y="16"
            textAnchor="middle"
            style={{ direction: "ltr", unicodeBidi: "plaintext" }}
            fill="#FDBA74"
            fontSize="10"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            0.0.0.0 DROP
          </text>
        </g>

        {/* Right Node: Clean Internet */}
        <g transform="translate(646, 84)">
          <rect
            width="146"
            height="92"
            rx="16"
            fill="#0D0F12"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1.2"
          />
          <circle
            cx="73"
            cy="38"
            r="19"
            fill="rgba(16, 185, 129, 0.08)"
            stroke="#34D399"
            strokeWidth="1.3"
          />
          <ellipse
            cx="73"
            cy="38"
            rx="8.5"
            ry="19"
            fill="none"
            stroke="#34D399"
            strokeOpacity="0.65"
            strokeWidth="1.1"
          />
          <line
            x1="54"
            y1="38"
            x2="92"
            y2="38"
            stroke="#34D399"
            strokeOpacity="0.65"
            strokeWidth="1.1"
          />
          <text
            x="73"
            y="77"
            textAnchor="middle"
            fill="#E2E6EC"
            fontSize="11"
            fontWeight="600"
          >
            {locale === "he" ? "אינטרנט נקי" : "Clean Internet"}
          </text>
        </g>
      </svg>
    </div>
  );
}
