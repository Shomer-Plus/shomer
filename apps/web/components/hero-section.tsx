"use client";

import React, { useSyncExternalStore } from "react";
import { Download, ArrowUpRight } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { ShomerAppPreview } from "./shomer-app-preview";

const emptySubscribe = () => () => {};

function detectOsName(): string {
  const ua = window.navigator.userAgent.toLowerCase();
  if (ua.includes("iphone") || ua.includes("ipad")) return "iOS";
  if (ua.includes("android")) return "Android";
  if (ua.includes("mac")) return "macOS";
  if (ua.includes("linux")) return "Linux";
  return "Windows";
}

export function HeroSection() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const osName = useSyncExternalStore(emptySubscribe, detectOsName, () => "Windows");

  return (
    <section id="top" className="relative overflow-hidden pt-16 pb-16 sm:pt-20 sm:pb-20">
      {/* Subtle 48px Grid Texture — zero glowing blobs */}
      <div className="t3-grid-bg pointer-events-none absolute inset-0" />

      <div className="relative z-10 mx-auto max-w-[1240px] px-5 text-center sm:px-8">
        <h1
          style={{
            fontSize: "clamp(38px, 5.4vw, 72px)",
            lineHeight: 1.05,
            letterSpacing: "-0.03em",
            color: "var(--fg)",
          }}
          className="mx-auto max-w-[20ch] font-semibold"
        >
          {isHe
            ? "הגנת התוכן הפתוחה לכל מכשירי הבית."
            : "The open-source content filter for every device."}
        </h1>

        <p
          style={{
            color: "var(--fg-muted)",
            fontSize: "clamp(16px, 1.4vw, 19px)",
            lineHeight: 1.55,
          }}
          className="mx-auto mt-5 max-w-[700px]"
        >
          {isHe
            ? "חוסם תוכן לא הולם, מסנן ערוצי WhatsApp, נועל חיפוש Google נקי וחנות אפליקציות — מקומית על המכשיר, בלי ענן ובלי מנוי חודשי."
            : "Block adult sites, filter WhatsApp Channels, enforce clean Google Search and App Store locks — locally on your device, zero cloud, zero monthly fees."}
        </p>

        {/* Exact t3.codes Vertical Centered CTA Stack */}
        <div className="mt-9 flex flex-col items-center gap-3.5">
          <a
            href="#platforms"
            className="t3-btn-primary inline-flex items-center gap-2.5 px-[22px] py-[14px] text-[15px]"
          >
            <Download className="h-4 w-4" />
            <span>
              {isHe ? `הורדה חינם עבור ${osName}` : `Download for ${osName}`}
            </span>
          </a>

          <a
            href="#open-source"
            style={{ color: "var(--fg-muted)" }}
            className="inline-flex items-center gap-1 text-[14px] transition-colors hover:text-[var(--fg)]"
          >
            <span>
              {isHe
                ? "100% חינם וללא פרסומות — איך זה עובד"
                : "100% free and ad-free — see how it works"}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <p style={{ color: "var(--fg-dim)" }} className="text-[13px]">
            {isHe ? "זמין לכל המכשירים: " : "Also available on: "}
            <a href="#platforms" className="underline underline-offset-4 hover:text-[var(--fg)]">
              Windows
            </a>{" "}
            ·{" "}
            <a href="#platforms" className="underline underline-offset-4 hover:text-[var(--fg)]">
              macOS
            </a>{" "}
            ·{" "}
            <a href="#platforms" className="underline underline-offset-4 hover:text-[var(--fg)]">
              Linux
            </a>{" "}
            ·{" "}
            <a href="#platforms" className="underline underline-offset-4 hover:text-[var(--fg)]">
              Android
            </a>{" "}
            ·{" "}
            <a href="#platforms" className="underline underline-offset-4 hover:text-[var(--fg)]">
              iOS
            </a>
          </p>
        </div>

        {/* Full-width flat 3-pane Shomer desktop/phone control-plane preview */}
        <ShomerAppPreview />
      </div>
    </section>
  );
}
