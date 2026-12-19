"use client";

import React from "react";
import { motion } from "framer-motion";
import { Download, ArrowUpRight } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useDetectedOsName } from "@/lib/detect-os";
import { ANDROID_STANDARD_APK_URL, WINDOWS_INSTALLER_URL } from "@/lib/downloads";
import { HeroWaveCanvas } from "./hero-wave-canvas";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function HeroSection() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const osName = useDetectedOsName();

  return (
    <section
      id="top"
      className="relative -mt-[64px] overflow-hidden pt-[128px] pb-6 sm:pt-[156px] sm:pb-10"
    >
      {/* Layered radial studio lighting seamlessly fading from top-0 (zero seam above navbar) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px] sm:h-[580px]"
        style={{
          background:
            "radial-gradient(ellipse 72% 60% at 50% 10%, rgba(16, 185, 129, 0.13) 0%, rgba(6, 182, 212, 0.05) 45%, transparent 78%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[300px] sm:h-[380px]"
        style={{
          background:
            "radial-gradient(ellipse 40% 48% at 50% 18%, rgba(163, 230, 53, 0.11) 0%, rgba(16, 185, 129, 0.04) 50%, transparent 78%)",
        }}
      />

      {/* Ultra-Bold Minimal Display Typography */}
      <div className="relative z-10 mx-auto max-w-[1100px] px-5 text-center sm:px-8">
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          style={{
            fontSize: "clamp(56px, 8.6vw, 110px)",
            lineHeight: 0.94,
            letterSpacing: "-0.045em",
            color: "var(--fg)",
          }}
          className="mx-auto font-bold"
        >
          {isHe ? (
            <>
              שומר
              <span
                style={{
                  color: "var(--brand-plus)",
                  textShadow: "0 0 32px rgba(163, 230, 53, 0.35)",
                }}
              >
                +
              </span>
            </>
          ) : (
            <>
              Shomer
              <span
                style={{
                  color: "var(--brand-plus)",
                  textShadow: "0 0 32px rgba(163, 230, 53, 0.35)",
                }}
              >
                +
              </span>
            </>
          )}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
          style={{
            color: "var(--fg-muted)",
            fontSize: "clamp(18px, 2.15vw, 25px)",
            lineHeight: 1.38,
            letterSpacing: "-0.018em",
          }}
          className="mx-auto mt-5 max-w-[680px] font-medium text-balance"
        >
          {isHe
            ? "אינטרנט נקי בכל המכשירים בבית. בלי מנוי, בלי ענן, בלי סיבוכים."
            : "Clean internet on every device at home. Zero fees, zero cloud, zero friction."}
        </motion.p>

        {/* Flagship Monochrome High-Contrast CTA Row */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15, ease: EASE_OUT }}
          className="mx-auto mt-8 flex max-w-[360px] flex-col items-stretch justify-center gap-3 sm:mt-9 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5"
        >
          {osName === "Android" || osName === "Windows" ? (
            <a
              href={osName === "Android" ? ANDROID_STANDARD_APK_URL : WINDOWS_INSTALLER_URL}
              download
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
                borderRadius: "var(--radius-btn)",
              }}
              className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 px-7 py-3.5 text-[15px] font-semibold tracking-tight shadow-[0_0_28px_rgba(163,230,53,0.18),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-[#a3e635]/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_42px_rgba(163,230,53,0.34),0_4px_16px_rgba(16,185,129,0.16)] sm:w-auto"
            >
              <Download className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" />
              <span>
                {osName === "Android"
                  ? isHe
                    ? "הורדה חינם ל-Android (.apk)"
                    : "Download for Android (.apk)"
                  : isHe
                    ? "הורדה חינם ל-Windows (.exe)"
                    : "Download for Windows (.exe)"}
              </span>
            </a>
          ) : (
            <a
              href="/dashboard"
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
                borderRadius: "var(--radius-btn)",
              }}
              className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 px-7 py-3.5 text-[15px] font-semibold tracking-tight shadow-[0_0_28px_rgba(163,230,53,0.18),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-[#a3e635]/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_42px_rgba(163,230,53,0.34),0_4px_16px_rgba(16,185,129,0.16)] sm:w-auto"
            >
              <Download className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" />
              <span>
                {isHe
                  ? `התחל בחינם ל-${osName}`
                  : `Start Free for ${osName}`}
              </span>
            </a>
          )}

          <a
            href="/dashboard"
            className="t3-btn-ghost astra-glass inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-6 py-3.5 text-[15px] font-medium sm:w-auto"
          >
            <span>
              {isHe ? "פתיחת חשבון / דשבורד" : "Create Account / Dashboard"}
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0" />
          </a>
        </motion.div>

        {/* Clean Micro-Trust Line */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.24 }}
          style={{ color: "var(--fg-dim)" }}
          className="mx-auto mt-5 max-w-[360px] text-[12.5px] font-normal leading-relaxed tracking-wide text-balance sm:max-w-none sm:text-[13px]"
        >
          {isHe
            ? "חינם לתמיד · עובד על כל מכשיר · כפתור איפוס חירום מובנה"
            : "Free forever · Works on every OS · 1-Click Emergency Reset"}
        </motion.p>
      </div>

      {/* Edge-to-Edge 60fps Generative Light-Wave Ribbon (always immediately visible, never trapped at opacity 0) */}
      <div className="relative z-10 w-full">
        <HeroWaveCanvas isRtl={isHe} />
      </div>
    </section>
  );
}
