"use client";

import React from "react";
import { motion } from "framer-motion";
import { Download, ArrowUpRight } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useDetectedOsName } from "@/lib/detect-os";
import { ANDROID_STANDARD_APK_URL, WINDOWS_INSTALLER_URL } from "@/lib/downloads";
import { HeroWaveCanvas } from "./hero-wave-canvas";
import { HeroTitaniumStage } from "./hero-titanium-stage";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function HeroSection() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const osName = useDetectedOsName();

  return (
    <section
      id="top"
      className="relative -mt-[64px] overflow-hidden pt-[104px] pb-12 sm:pt-[136px] sm:pb-20"
    >
      {/* Layered radial studio lighting seamlessly fading from top-0 (zero seam above navbar) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] sm:h-[540px]"
        style={{
          background:
            "radial-gradient(ellipse 72% 60% at 50% 10%, rgba(16, 185, 129, 0.12) 0%, rgba(6, 182, 212, 0.04) 45%, transparent 78%)",
        }}
      />

      {/* MOBILE ONLY: Wave glides cleanly BEHIND `שומר+` typography (zero wasted space below!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[76px] z-0 opacity-85 md:hidden"
        style={{
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)",
        }}
      >
        <HeroWaveCanvas isRtl={isHe} className="relative h-[200px] w-full select-none" />
      </div>

      {/* Ultra-Bold Minimal Display Typography */}
      <div className="relative z-10 mx-auto max-w-[1100px] px-5 text-center sm:px-8">
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          style={{
            fontSize: "clamp(58px, 8.2vw, 96px)",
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
            fontSize: "clamp(16.5px, 2vw, 23px)",
            lineHeight: 1.38,
            letterSpacing: "-0.018em",
          }}
          className="mx-auto mt-4 max-w-[640px] font-medium text-balance"
        >
          {isHe
            ? "אינטרנט נקי בכל המכשירים בבית. בלי מנוי, בלי ענן, בלי סיבוכים."
            : "Clean internet on every device at home. Zero fees, zero cloud, zero friction."}
        </motion.p>

        {/* Flagship Monochrome High-Contrast CTA Row — compact side-by-side on mobile */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15, ease: EASE_OUT }}
          className="mx-auto mt-6 grid max-w-[390px] grid-cols-[1.35fr_1fr] items-center gap-2.5 sm:mt-7 sm:flex sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-3.5"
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
              className="group inline-flex min-h-[48px] items-center justify-center gap-2 px-4 py-3 text-[13.5px] font-semibold tracking-tight shadow-[0_0_28px_rgba(163,230,53,0.18),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-[#a3e635]/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_42px_rgba(163,230,53,0.34),0_4px_16px_rgba(16,185,129,0.16)] sm:px-7 sm:py-3.5 sm:text-[15px]"
            >
              <Download className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" />
              <span className="truncate">
                {osName === "Android"
                  ? isHe
                    ? "הורדה ל-Android"
                    : "Download Android"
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
              className="group inline-flex min-h-[48px] items-center justify-center gap-2 px-4 py-3 text-[13.5px] font-semibold tracking-tight shadow-[0_0_28px_rgba(163,230,53,0.18),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-[#a3e635]/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_42px_rgba(163,230,53,0.34),0_4px_16px_rgba(16,185,129,0.16)] sm:px-7 sm:py-3.5 sm:text-[15px]"
            >
              <Download className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" />
              <span className="truncate">
                {isHe
                  ? `התחל ל-${osName}`
                  : `Start for ${osName}`}
              </span>
            </a>
          )}

          <a
            href="/dashboard"
            className="t3-btn-ghost astra-glass inline-flex min-h-[48px] items-center justify-center gap-1.5 px-4 py-3 text-[13.5px] font-medium sm:gap-2 sm:px-6 sm:py-3.5 sm:text-[15px]"
          >
            <span className="sm:hidden">{isHe ? "דשבורד" : "Dashboard"}</span>
            <span className="hidden sm:inline">
              {isHe ? "פתיחת חשבון / דשבורד" : "Create Account / Dashboard"}
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0" />
          </a>
        </motion.div>
      </div>

      {/* Flagship E4 Apple Titanium Studio Stage (Desktop) + M4-C Overlapping Stage (Mobile) */}
      <div className="relative mt-6 md:mt-10">
        {/* DESKTOP ONLY: Optical Wave Horizon backlighting the Titanium Hardware Stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-12 z-0 hidden opacity-80 md:block"
        >
          <HeroWaveCanvas isRtl={isHe} className="relative h-[260px] w-full select-none" />
        </div>

        <HeroTitaniumStage isHe={isHe} />
      </div>
    </section>
  );
}
