"use client";

import React, { useState } from "react";
import {
  Check,
  Download,
  Laptop,
  Lock,
  Smartphone,
  Tablet,
  ShieldCheck,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import {
  downloadIosProfile,
  downloadShomerConfig,
  type LevelKey,
} from "@/lib/config-export";

type DeviceId = "desktop" | "android" | "ios";

const LEVEL_RULES: Record<
  LevelKey,
  Array<{
    id: string;
    labelHe: string;
    labelEn: string;
    metaHe: string;
    metaEn: string;
    verdict: string;
    ok: boolean;
  }>
> = {
  kosher: [
    {
      id: "whatsapp",
      labelHe: "WhatsApp — הודעות וקבוצות בלבד",
      labelEn: "WhatsApp — Chats & groups only",
      metaHe: "ערוצים, סטטוסים ולינקים לא מסוננים חסומים",
      metaEn: "Channels, Discover & unfiltered links blocked",
      verdict: "FILTERED",
      ok: true,
    },
    {
      id: "google",
      labelHe: "Google Search — תוצאות נקיות בלבד",
      labelEn: "Google Search — Clean results only",
      metaHe: "SafeSearch כפוי ברמת DNS (216.239.38.120)",
      metaEn: "Strict SafeSearch enforced at DNS layer",
      verdict: "ENFORCED",
      ok: true,
    },
    {
      id: "store",
      labelHe: "חנות אפליקציות (Play / App Store)",
      labelEn: "App Store / Google Play Lock",
      metaHe: "התקנת אפליקציה חדשה דורשת אישור שותף",
      metaEn: "New app installs require Guardian approval",
      verdict: "LOCKED",
      ok: false,
    },
    {
      id: "adult",
      labelHe: "תוכן למבוגרים, הימורים ורשתות חברתיות",
      labelEn: "Adult, Gambling & Social Networks",
      metaHe: "420,000+ דומיינים מ-OISD + HaGeZi + UT1",
      metaEn: "420,000+ domains from OISD + HaGeZi + UT1",
      verdict: "0.0.0.0",
      ok: false,
    },
  ],
  family: [
    {
      id: "adult",
      labelHe: "פורנוגרפיה, הימורים ונוזקות",
      labelEn: "Pornography, Gambling & Malware",
      metaHe: "חסימה מקומית ב-0.2ms ללא שרת ענן",
      metaEn: "Blocked locally in 0.2ms • Zero cloud",
      verdict: "0.0.0.0",
      ok: false,
    },
    {
      id: "google",
      labelHe: "Google, Bing & YouTube Restricted",
      labelEn: "Google, Bing & YouTube Restricted",
      metaHe: "חיפוש בטוח ומצב מוגבל כפויים",
      metaEn: "SafeSearch & Restricted Mode active",
      verdict: "ENFORCED",
      ok: true,
    },
    {
      id: "bypass",
      labelHe: "חסימת DoH, פורט 853 ושרתי VPN עוקפים",
      labelEn: "DoH, Port 853 & Bypass VPN Block",
      metaHe: "מדיניות Chrome/Edge/Firefox + WFP / pf",
      metaEn: "Browser policies + OS firewall rules",
      verdict: "PROTECTED",
      ok: true,
    },
    {
      id: "social",
      labelHe: "רשתות חברתיות (TikTok / Instagram)",
      labelEn: "Social Media (TikTok / Instagram)",
      metaHe: "מותר למבוגרים • ניתן לנעילה בלחיצה",
      metaEn: "Allowed in Family • Toggleable anytime",
      verdict: "ALLOW",
      ok: true,
    },
  ],
  focus: [
    {
      id: "social",
      labelHe: "TikTok, Instagram, X, Reddit, YouTube Shorts",
      labelEn: "TikTok, Instagram, X, Reddit, Shorts",
      metaHe: "חסום לחלוטין לריכוז ועבודה עמוקה",
      metaEn: "Blocked for deep work & study sessions",
      verdict: "0.0.0.0",
      ok: false,
    },
    {
      id: "gaming",
      labelHe: "אתרי משחקים וסטרימינג",
      labelEn: "Gaming & Streaming Platforms",
      metaHe: "חסום בשעות מיקוד מוגדרות",
      metaEn: "Blocked during configured focus hours",
      verdict: "0.0.0.0",
      ok: false,
    },
    {
      id: "adult",
      labelHe: "תוכן למבוגרים והימורים",
      labelEn: "Adult Content & Gambling",
      metaHe: "חסימה תמידית ברמת המכשיר",
      metaEn: "Always-on local DNS sinkhole",
      verdict: "0.0.0.0",
      ok: false,
    },
    {
      id: "delay",
      labelHe: "השהיית זמן נגד ביטול אימפולסיבי",
      labelEn: "Time-Delay Anti-Impulse Cooldown",
      metaHe: "המתנה של 48 שעות לפני פתיחה מחדש",
      metaEn: "48h mandatory wait before unlocking",
      verdict: "48h LOCK",
      ok: true,
    },
  ],
};

export function ShomerAppPreview() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const [device, setDevice] = useState<DeviceId>("desktop");
  const [level, setLevel] = useState<LevelKey>("kosher");
  const [exported, setExported] = useState(false);

  const devices: Array<{
    id: DeviceId;
    nameHe: string;
    nameEn: string;
    os: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "desktop",
      nameHe: "מחשב ביתי",
      nameEn: "Home Desktop",
      os: "Windows • Rust",
      icon: Laptop,
    },
    {
      id: "android",
      nameHe: "טלפון כשר / מוגן",
      nameEn: "Protected Phone",
      os: "Android MDM",
      icon: Smartphone,
    },
    {
      id: "ios",
      nameHe: "אייפד משפחתי",
      nameEn: "Family iPad",
      os: "iOS Supervised",
      icon: Tablet,
    },
  ];

  const handleExport = () => {
    const cats =
      level === "kosher"
        ? ["adult", "gambling", "malware", "violence", "vpn_bypass", "social"]
        : level === "family"
          ? ["adult", "gambling", "malware", "violence", "vpn_bypass"]
          : ["adult", "gambling", "malware", "social", "gaming", "streaming"];
    if (device === "ios") {
      downloadIosProfile(level);
    } else {
      downloadShomerConfig(level, cats);
    }
    setExported(true);
    setTimeout(() => setExported(false), 2000);
  };

  return (
    <div
      id="simulator"
      style={{
        backgroundColor: "var(--bg-card)",
        boxShadow: "0 0 0 1px var(--border-strong)",
      }}
      className="mx-auto mt-14 max-w-[1160px] overflow-hidden rounded-[12px] text-start"
    >
      {/* Flat 3-Pane Control Plane (t3.codes proportions — no fake browser chrome) */}
      <div className="grid lg:grid-cols-[240px_1fr_260px]">
        {/* Pane 1: Devices Rail */}
        <div
          style={{
            backgroundColor: "var(--bg-elev)",
            borderColor: "var(--border)",
          }}
          className="border-b p-4 lg:border-b-0 lg:border-e"
        >
          <div
            style={{ color: "var(--fg-dim)" }}
            className="mb-3 px-2 font-mono text-[11px] font-medium uppercase tracking-wider"
          >
            {isHe ? "מכשירים מוגנים" : "Protected Devices"}
          </div>

          <div className="space-y-1">
            {devices.map((d) => {
              const Icon = d.icon;
              const active = device === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDevice(d.id)}
                  style={{
                    backgroundColor: active ? "var(--bg-subtle)" : "transparent",
                    borderColor: active ? "var(--border-strong)" : "transparent",
                    color: active ? "var(--fg)" : "var(--fg-muted)",
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] border px-2.5 py-2 text-start transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium">
                        {isHe ? d.nameHe : d.nameEn}
                      </div>
                      <div
                        dir="ltr"
                        style={{ color: "var(--fg-dim)" }}
                        className="truncate font-mono text-[10px]"
                      >
                        {d.os}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{ backgroundColor: "var(--ok)" }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                </button>
              );
            })}
          </div>

          <div
            style={{ borderColor: "var(--border)", color: "var(--fg-dim)" }}
            className="mt-6 border-t pt-4 font-mono text-[11px] space-y-1.5"
          >
            <div className="flex justify-between">
              <span>{isHe ? "תעבורה בענן" : "Cloud traffic"}</span>
              <span dir="ltr" style={{ color: "var(--ok)" }}>0 KB</span>
            </div>
            <div className="flex justify-between">
              <span>{isHe ? "זמן תגובה" : "DNS latency"}</span>
              <span style={{ color: "var(--fg)" }}>0.3ms</span>
            </div>
          </div>
        </div>

        {/* Pane 2: Active Protection Rules */}
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" style={{ color: "var(--ok)" }} />
              <span className="text-[14px] font-semibold">
                {isHe ? "מדיניות סינון פעילה" : "Active Filter Policy"}
              </span>
            </div>

            {/* Segmented Level Switcher */}
            <div
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border)",
              }}
              className="inline-flex rounded-[8px] border p-0.5 text-[12px]"
            >
              {(
                [
                  { id: "kosher", he: "כשר / מלא", en: "Full / Kosher" },
                  { id: "family", he: "משפחתי", en: "Family" },
                  { id: "focus", he: "מיקוד", en: "Focus" },
                ] as const
              ).map((tab) => {
                const active = level === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLevel(tab.id)}
                    style={{
                      backgroundColor: active ? "var(--inv-bg)" : "transparent",
                      color: active ? "var(--inv-fg)" : "var(--fg-muted)",
                    }}
                    className="rounded-[6px] px-3 py-1 font-medium transition-colors cursor-pointer"
                  >
                    {isHe ? tab.he : tab.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hairline-Divided Rule Table (t3.codes unified container style) */}
          <div
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-elev)" }}
            className="divide-y divide-[var(--border)] overflow-hidden rounded-[8px] border"
          >
            {LEVEL_RULES[level].map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium">
                    {isHe ? rule.labelHe : rule.labelEn}
                  </div>
                  <div
                    style={{ color: "var(--fg-dim)" }}
                    className="truncate text-[12px]"
                  >
                    {isHe ? rule.metaHe : rule.metaEn}
                  </div>
                </div>
                <span
                  dir="ltr"
                  style={{
                    color: rule.ok ? "var(--ok)" : "var(--fg-muted)",
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg-card)",
                  }}
                  className="shrink-0 rounded-[6px] border px-2 py-0.5 font-mono text-[11px] font-medium"
                >
                  {rule.verdict}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Pane 3: Inspector & One-Click Export Rail */}
        <div
          style={{
            backgroundColor: "var(--bg-elev)",
            borderColor: "var(--border)",
          }}
          className="flex flex-col justify-between border-t p-5 lg:border-t-0 lg:border-s"
        >
          <div>
            <div
              style={{ color: "var(--fg-dim)" }}
              className="mb-3 font-mono text-[11px] font-medium uppercase tracking-wider"
            >
              {isHe ? "סטטוס מנוע מקומי" : "Local Engine Status"}
            </div>

            <div className="space-y-2.5 text-[12px]">
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--fg-muted)" }}>
                  {isHe ? "שרת DNS" : "DNS Bind"}
                </span>
                <span dir="ltr" className="font-mono">
                  127.0.0.1:53
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--fg-muted)" }}>
                  {isHe ? "זיכרון (RAM)" : "Memory"}
                </span>
                <span dir="ltr" className="font-mono">
                  14.2 MB
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--fg-muted)" }}>
                  {isHe ? "נעילת הסרה" : "Lock Mode"}
                </span>
                <span className="inline-flex items-center gap-1 font-mono" style={{ color: "var(--ok)" }}>
                  <Lock className="h-3 w-3" />
                  Guardian PIN
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <button
              type="button"
              onClick={handleExport}
              className="t3-btn-primary flex w-full items-center justify-center gap-2 px-4 py-2.5 text-[13px] cursor-pointer"
            >
              {exported ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>{isHe ? "הקובץ הורד!" : "Exported!"}</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>
                    {device === "ios"
                      ? isHe
                        ? "הורד פרופיל iOS"
                        : "Export iOS Profile"
                      : isHe
                        ? "ייצוא קובץ הגדרות"
                        : "Export Config JSON"}
                  </span>
                </>
              )}
            </button>
            <p
              style={{ color: "var(--fg-dim)" }}
              className="text-center font-mono text-[10px]"
            >
              {device === "ios" ? "shomer.mobileconfig" : "shomer-config.json"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
