"use client";

import React, { useState } from "react";
import { Check, Download } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import {
  downloadIosProfile,
  downloadShomerConfig,
  triggerFileDownload,
} from "@/lib/config-export";
import { generateMacOsMobileConfig } from "@/lib/macos-profile-builder";
import { generateLinuxSetupScript } from "@/lib/linux-script-builder";
import { WINDOWS_INSTALLER_URL } from "@/lib/downloads";
import { PlatformBrandIcon } from "./brand-icons";

type OsKey = "ios" | "android" | "windows" | "macos" | "linux";

const PLATFORMS: Array<{
  id: OsKey;
  name: string;
  subHe: string;
  subEn: string;
  descHe: string;
  descEn: string;
  btnHe: string;
  btnEn: string;
}> = [
  {
    id: "ios",
    name: "iPhone / iPad",
    subHe: "פרופיל .mobileconfig",
    subEn: ".mobileconfig profile",
    descHe: "פרופיל DNS מוצפן בהתקנה מהירה לסינון אתרים. לנעילת App Store ורשימת אפליקציות מאושרות נדרש מצב Supervised (הגדרה חד-פעמית ב-Apple Configurator).",
    descEn: "Quick encrypted DNS profile for web filtering. Locking the App Store and allowlisting apps requires Apple Supervised Mode (one-time setup via Apple Configurator).",
    btnHe: "הורדה ל-iPhone / iPad",
    btnEn: "Download for iPhone / iPad",
  },
  {
    id: "android",
    name: "Android",
    subHe: "Private DNS ומדיניות",
    subEn: "Private DNS & Policy",
    descHe: "מגדירים Private DNS לכתובת family.cloudflare-dns.com לסינון מיידי, ומורידים קובץ מדיניות JSON. לנעילת Play Store ומניעת הסרה נדרש מצב Android Device Owner.",
    descEn: "Set Private DNS to family.cloudflare-dns.com for instant filtering and export your JSON policy. Locking the Play Store and blocking uninstall requires Android Device Owner.",
    btnHe: "הורדת הגדרות Android (.json)",
    btnEn: "Download Android Policy (.json)",
  },
  {
    id: "windows",
    name: "Windows",
    subHe: "מתקין Windows 10 / 11",
    subEn: "Windows 10 / 11 Installer",
    descHe: "מתקין קליל שמתחבר לחשבון המשפחתי, שומר חוקים מקומית גם בלי אינטרנט, וכולל כפתור חירום שמחזיר את הרשת ברגע.",
    descEn: "Lightweight installer that syncs your rules, caches them offline, and includes a 1-click Emergency Network Reset.",
    btnHe: "הורדה ל-Windows (.exe)",
    btnEn: "Download for Windows (.exe)",
  },
  {
    id: "macos",
    name: "macOS",
    subHe: "פרופיל .mobileconfig",
    subEn: ".mobileconfig profile",
    descHe: "פרופיל macOS מקורי (.mobileconfig) עם DNS מוצפן, סינון אתרים מובנה ורשימות חסימה והיתר — בהורדה ישירה מכאן או מהדשבורד.",
    descEn: "Native macOS profile (.mobileconfig) with encrypted DNS, built-in web filtering, and custom allow/block lists — download here or from your dashboard.",
    btnHe: "הורדת פרופיל macOS (.mobileconfig)",
    btnEn: "Download macOS Profile (.mobileconfig)",
  },
  {
    id: "linux",
    name: "Linux",
    subHe: "סקריפט התקנה + --reset",
    subEn: "Setup script + --reset",
    descHe: "סקריפט התקנה מאובטח (shomer-linux-setup.sh) שמגדיר DNS מוצפן ב-systemd-resolved, בודק חיבור חי לפני נעילה, וכולל פקודת --reset לשחזור מלא.",
    descEn: "Safe setup script (shomer-linux-setup.sh) for systemd-resolved DNS-over-TLS with live DNS checks, automatic rollback on error, and 1-command --reset recovery.",
    btnHe: "הורדת סקריפט Linux (.sh)",
    btnEn: "Download Linux Script (.sh)",
  },
];

export function PlatformsStrip() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const [selected, setSelected] = useState<OsKey>("ios");
  const [downloaded, setDownloaded] = useState(false);

  const active = PLATFORMS.find((p) => p.id === selected) ?? PLATFORMS[0];

  const handleDownload = () => {
    if (active.id === "ios") {
      downloadIosProfile("kosher");
    } else if (active.id === "windows") {
      const a = document.createElement("a");
      a.href = WINDOWS_INSTALLER_URL;
      a.target = "_blank";
      a.rel = "noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else if (active.id === "macos") {
      const xml = generateMacOsMobileConfig({
        deviceName: "Mac",
        level: "family",
        blockGoogleImages: false,
      });
      triggerFileDownload(
        "shomer-macos-family.mobileconfig",
        xml,
        "application/x-apple-aspen-config"
      );
    } else if (active.id === "linux") {
      const script = generateLinuxSetupScript({
        deviceName: "Linux",
        level: "family",
      });
      triggerFileDownload(
        "shomer-linux-setup.sh",
        script,
        "text/x-shellscript"
      );
    } else {
      downloadShomerConfig("kosher", [
        "adult",
        "gambling",
        "malware",
        "violence",
        "vpn_bypass",
        "social",
      ]);
    }
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  const specs = isHe
    ? [
        "חשבון משפחתי אחד שמסנכרן הגדרות לכל המכשירים",
        "החוקים נשמרים מקומית על המכשיר ועובדים גם בלי אינטרנט",
        "היסטוריית הגלישה לא נשמרת בשרתי שומר (שאילתות מותרות מופנות מוצפנות ל-Cloudflare Family)",
      ]
    : [
        "One family account keeps policy rules synced across devices",
        "Rules are cached on-device and keep working even offline",
        "Zero browsing logs on Shomer servers (allowed queries resolve via encrypted Cloudflare Family)",
      ];

  return (
    <section
      id="platforms"
      style={{ borderTop: "1px solid var(--border)" }}
      className="scroll-mt-20 py-20"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="mb-10 max-w-[680px]">
          <h2
            style={{
              fontSize: "clamp(30px, 3.8vw, 46px)",
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: "var(--fg)",
            }}
            className="font-semibold"
          >
            {isHe ? "הגנה אחת. לכל המכשירים בבית." : "One shield. Every device at home."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 max-w-[620px] text-[17px] leading-[1.55]"
          >
            {isHe
              ? "בוחרים מכשיר, מורידים ומתחברים לחשבון המשפחתי — וההגנה עובדת בשקט ברקע."
              : "Pick your device, download, and sign in to your family account — protection stays in sync automatically."}
          </p>
        </div>

        {/* Unified Segmented Platform Strip */}
        <div
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--bg-card)",
          }}
          className="grid grid-cols-2 overflow-hidden rounded-[12px] border sm:grid-cols-3 lg:grid-cols-5"
        >
          {PLATFORMS.map((p, idx) => {
            const isSelected = selected === p.id;
            const isOrphanLast = idx === PLATFORMS.length - 1;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p.id)}
                style={{
                  backgroundColor: isSelected ? "var(--bg-subtle)" : "transparent",
                  borderColor: "var(--border)",
                }}
                className={`flex items-center gap-2.5 px-3.5 py-4 text-start transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer sm:gap-3 sm:px-5 sm:py-5 ${
                  idx > 0 ? "border-t sm:border-t-0 lg:border-s" : ""
                } ${isOrphanLast ? "col-span-2 sm:col-span-1" : ""}`}
              >
                <PlatformBrandIcon
                  platform={p.id}
                  className="h-5 w-5 shrink-0 sm:h-6 sm:w-6"
                  style={{ color: isSelected ? "var(--brand)" : "var(--fg-muted)" }}
                />
                <div className="min-w-0">
                  <div
                    style={{ color: "var(--fg)" }}
                    className="text-[13.5px] font-medium sm:truncate sm:text-[14px]"
                  >
                    {p.name}
                  </div>
                  <div
                    style={{ color: "var(--fg-dim)" }}
                    className="text-[11px] leading-snug sm:truncate"
                  >
                    {isHe ? p.subHe : p.subEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean Friendly Download Bar (NO CLI commands!) */}
        <div
          style={{
            backgroundColor: "var(--bg-elev)",
            borderColor: "var(--border)",
          }}
          className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border px-5 py-4"
        >
          <p style={{ color: "var(--fg-muted)" }} className="max-w-2xl text-[14px]">
            {isHe ? active.descHe : active.descEn}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {active.id === "windows" && (
              <a
                href="/downloads/Reset-ShomerNetwork.ps1"
                download="Reset-ShomerNetwork.ps1"
                className="t3-btn-ghost inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-[13px]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isHe ? "סקריפט איפוס חירום (.ps1)" : "Emergency Reset Script (.ps1)"}
                </span>
              </a>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="t3-btn-primary inline-flex shrink-0 items-center gap-2 px-5 py-2.5 text-[14px] cursor-pointer"
            >
              {downloaded ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>{isHe ? "ההורדה החלה!" : "Download started!"}</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>{isHe ? active.btnHe : active.btnEn}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Bottom 3-Spec Hairline Row */}
        <div
          style={{ borderTop: "1px solid var(--border)", color: "var(--fg-muted)" }}
          className="mt-7 flex flex-wrap gap-x-8 gap-y-3 pt-6 text-[13px]"
        >
          {specs.map((spec) => (
            <div key={spec} className="inline-flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" style={{ color: "var(--ok)" }} />
              <span>{spec}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
