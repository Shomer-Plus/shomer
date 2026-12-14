"use client";

import React, { useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { downloadIosProfile } from "@/lib/config-export";
import { ShomerLogo } from "./shomer-logo";

const emptySubscribe = () => () => {};

function detectOsName(): string {
  const ua = window.navigator.userAgent.toLowerCase();
  if (ua.includes("iphone") || ua.includes("ipad")) return "iOS";
  if (ua.includes("android")) return "Android";
  if (ua.includes("mac")) return "macOS";
  if (ua.includes("linux")) return "Linux";
  return "Windows";
}

export function Footer() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const osName = useSyncExternalStore(emptySubscribe, detectOsName, () => "Windows");

  return (
    <>
      {/* Exact t3.codes Final CTA (.sec-cta) */}
      <section
        style={{ borderTop: "1px solid var(--border)" }}
        className="py-24 text-center"
      >
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <h2
            style={{
              fontSize: "clamp(36px, 5.5vw, 68px)",
              lineHeight: 1.05,
              letterSpacing: "-0.03em",
              color: "var(--fg)",
            }}
            className="mx-auto max-w-[18ch] font-semibold"
          >
            {isHe
              ? "המשפחה שלך ראויה לאינטרנט נקי בחינם."
              : "Your family deserves a clean internet for free."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mx-auto mt-5 max-w-[540px] text-[17px] leading-[1.55]"
          >
            {isHe
              ? "פועל מקומית על המכשיר, מוגן בנעילת שותף, וקוד פתוח מלא לקהילה."
              : "Runs locally on-device, secured with Guardian Lock, and 100% open source."}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#platforms"
              className="t3-btn-primary inline-flex items-center gap-2 px-[22px] py-[14px] text-[15px]"
            >
              <Download className="h-4 w-4" />
              <span>
                {isHe ? `הורדה עבור ${osName}` : `Download for ${osName}`}
              </span>
            </a>
            <button
              type="button"
              onClick={() => downloadIosProfile("kosher")}
              className="t3-btn-ghost px-[22px] py-[14px] text-[15px] cursor-pointer"
            >
              {isHe ? "פרופיל iOS (.mobileconfig)" : "iOS Profile (.mobileconfig)"}
            </button>
          </div>
        </div>
      </section>

      {/* Single-Row Hairline Footer (exact t3.codes ~93px bar) */}
      <footer
        style={{ borderTop: "1px solid var(--border)" }}
        className="py-8"
      >
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-4 px-5 sm:flex-row sm:px-8">
          <div className="flex items-center gap-2.5 text-[13px]" style={{ color: "var(--fg-dim)" }}>
            <ShomerLogo className="h-5 w-5" />
            <span>© 2026 Shomer (שומר)</span>
          </div>

          <div
            style={{ color: "var(--fg-muted)" }}
            className="flex flex-wrap items-center gap-5 text-[13px]"
          >
            <a href="#top" className="hover:text-[var(--fg)]">
              {isHe ? "ראשי" : "Home"}
            </a>
            <a href="#simulator" className="hover:text-[var(--fg)]">
              {isHe ? "מדיניות סינון" : "Policies"}
            </a>
            <a href="#platforms" className="hover:text-[var(--fg)]">
              Windows · macOS · Linux
            </a>
            <a href="#platforms" className="hover:text-[var(--fg)]">
              Android · iOS
            </a>
            <a href="#open-source" className="hover:text-[var(--fg)]">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
