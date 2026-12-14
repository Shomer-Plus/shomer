"use client";

import React, { useState } from "react";
import { Check, Download, Laptop, Monitor, Smartphone, Terminal } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { downloadIosProfile, downloadShomerConfig } from "@/lib/config-export";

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
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  {
    id: "ios",
    name: "iPhone / iPad",
    subHe: "התקנה ישירה לאייפון",
    subEn: "Direct iPhone setup",
    descHe: "מורידים ישירות מהאתר ומחברים לחשבון המשפחתי — ללא צורך ב-App Store.",
    descEn: "Install directly from the website and link to your family account — no App Store needed.",
    btnHe: "הורד ל-iPhone / iPad",
    btnEn: "Download for iPhone / iPad",
    icon: Smartphone,
  },
  {
    id: "android",
    name: "Android",
    subHe: "הגנה מלאה לטלפון",
    subEn: "Full phone protection",
    descHe: "אפליקציה אחת קלילה שמתחברת לחשבון המשפחתי וחוסמת אתרים, אפליקציות וערוצי WhatsApp.",
    descEn: "One lightweight app linked to your family account, protecting apps, web, and WhatsApp Channels.",
    btnHe: "הורד ל-Android",
    btnEn: "Download for Android",
    icon: Smartphone,
  },
  {
    id: "windows",
    name: "Windows",
    subHe: "Windows 10 / 11",
    subEn: "Windows 10 / 11",
    descHe: "מתקין אחד קליל שמתחבר לחשבון שלך ושומר את ההגדרות מקומית על המחשב גם ללא אינטרנט.",
    descEn: "One lightweight installer that syncs your rules and caches them locally even offline.",
    btnHe: "הורד ל-Windows",
    btnEn: "Download for Windows",
    icon: Monitor,
  },
  {
    id: "macos",
    name: "macOS",
    subHe: "Apple Silicon & Intel",
    subEn: "Apple Silicon & Intel",
    descHe: "התקנה מהירה למק עם סנכרון אוטומטי לחשבון המשפחתי ונעילת שותף.",
    descEn: "Fast Mac installer with automatic family account sync and Guardian Lock.",
    btnHe: "הורד ל-macOS",
    btnEn: "Download for macOS",
    icon: Laptop,
  },
  {
    id: "linux",
    name: "Linux",
    subHe: "Ubuntu / Debian / Arch",
    subEn: "Ubuntu / Debian / Arch",
    descHe: "חבילת התקנה אחידה לכל הפצות הלינוקס עם סינון מקומי מהיר במיוחד.",
    descEn: "Unified lightweight package for all Linux distros with instant local filtering.",
    btnHe: "הורד ל-Linux",
    btnEn: "Download for Linux",
    icon: Terminal,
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
        "אותה האפליקציה לכולם — מתחברים לחשבון המשפחתי וזה עובד",
        "הגדרות נשמרות במטמון מקומי עם ניסיונות סנכרון חוזרים גם בלי רשת",
        "היסטוריית הגלישה לעולם לא נשמרת בשרתים שלנו",
      ]
    : [
        "One universal app for everyone — sign into your family account and go",
        "Rules cached locally on-device with automatic retries — works even offline",
        "Your browsing history is never stored on our servers",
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
            {isHe ? "אפליקציה אחת. כל המכשירים בבית." : "One app. Every device at home."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 max-w-[620px] text-[17px] leading-[1.55]"
          >
            {isHe
              ? "בלי פקודות מסובכות ובלי הגדרות טכניות. מורידים למכשיר, מתחברים לחשבון המשפחתי — וההגנה מתעדכנת אוטומטית."
              : "No terminal commands or technical setup. Download on each device, connect to your family account, and protection syncs automatically."}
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
            const Icon = p.icon;
            const isSelected = selected === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p.id)}
                style={{
                  backgroundColor: isSelected ? "var(--bg-subtle)" : "transparent",
                  borderColor: "var(--border)",
                }}
                className={`flex items-center gap-3 px-5 py-5 text-start transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer ${
                  idx > 0 ? "border-t sm:border-t-0 lg:border-s" : ""
                }`}
              >
                <Icon
                  className="h-6 w-6 shrink-0"
                  style={{ color: isSelected ? "var(--brand)" : "var(--fg-muted)" }}
                />
                <div className="min-w-0">
                  <div
                    style={{ color: "var(--fg)" }}
                    className="truncate text-[14px] font-medium"
                  >
                    {p.name}
                  </div>
                  <div
                    style={{ color: "var(--fg-dim)" }}
                    className="truncate text-[11px]"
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
