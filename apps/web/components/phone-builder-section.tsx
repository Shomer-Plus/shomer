"use client";

import React, { useMemo, useState } from "react";
import { Check, Code2, Download, Lock, Smartphone } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { triggerFileDownload } from "@/lib/config-export";
import {
  ESSENTIAL_APPS,
  generateAndroidPolicyJson,
  generateIosMobileConfig,
} from "@/lib/ios-profile-builder";

type MobilePlatform = "ios" | "android";

const DEFAULT_SELECTED = ESSENTIAL_APPS.filter((a) => a.defaultBusiness).map((a) => a.id);

export function PhoneBuilderSection() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  const [platform, setPlatform] = useState<MobilePlatform>("ios");
  const [selectedIds, setSelectedIds] = useState<string[]>(DEFAULT_SELECTED);
  const [hideAppStore, setHideAppStore] = useState(true);
  const [blockGoogleImages, setBlockGoogleImages] = useState(true);
  const [blockWhatsAppChannels, setBlockWhatsAppChannels] = useState(true);
  const [lockRemoval, setLockRemoval] = useState(true);
  const [guardianPin, setGuardianPin] = useState("");
  const [showRaw, setShowRaw] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const toggleApp = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const options = useMemo(
    () => ({
      selectedAppIds: selectedIds,
      hideAppStore,
      blockGoogleImagesAndYoutube: blockGoogleImages,
      blockWhatsAppChannels,
      lockProfileRemoval: lockRemoval,
      guardianPin,
    }),
    [
      selectedIds,
      hideAppStore,
      blockGoogleImages,
      blockWhatsAppChannels,
      lockRemoval,
      guardianPin,
    ]
  );

  const generatedOutput = useMemo(
    () =>
      platform === "ios"
        ? generateIosMobileConfig(options)
        : generateAndroidPolicyJson(options),
    [platform, options]
  );

  const handleDownload = () => {
    if (platform === "ios") {
      triggerFileDownload(
        "shomer-iphone-protection.mobileconfig",
        generatedOutput,
        "application/x-apple-aspen-config"
      );
    } else {
      triggerFileDownload(
        "shomer-android-policy.json",
        generatedOutput,
        "application/json"
      );
    }
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2200);
  };

  return (
    <section
      id="phone-builder"
      style={{ borderTop: "1px solid var(--border)" }}
      className="scroll-mt-20 py-20"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-[680px]">
            <h2
              style={{
                fontSize: "clamp(30px, 3.8vw, 46px)",
                lineHeight: 1.06,
                letterSpacing: "-0.03em",
                color: "var(--fg)",
              }}
              className="font-semibold"
            >
              {isHe
                ? "בנה לעצמך אייפון או אנדרואיד עסקי וכשר — ישירות מהאתר."
                : "Build your protected iPhone or Android — directly from the web."}
            </h2>
            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-4 text-[17px] leading-[1.55]"
            >
              {isHe
                ? "בלי App Store ובלי מנוי חודשי. סמן רק את האפליקציות שאתה צריך (WhatsApp, Waze, בנקים), נעל את השאר והורד פרופיל התקנה אמיתי."
                : "No App Store required and zero monthly fees. Check only the essential apps you need (WhatsApp, Waze, Banks), lock everything else, and download a real installation profile."}
            </p>
          </div>

          {/* Segmented iOS / Android Switch */}
          <div
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
            }}
            className="inline-flex rounded-[10px] border p-1 text-[13px]"
          >
            {(
              [
                { id: "ios", label: "iPhone / iPad (iOS)" },
                { id: "android", label: "Android" },
              ] as const
            ).map((tab) => {
              const active = platform === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlatform(tab.id)}
                  style={{
                    backgroundColor: active ? "var(--inv-bg)" : "transparent",
                    color: active ? "var(--inv-fg)" : "var(--fg-muted)",
                  }}
                  className="inline-flex items-center gap-2 rounded-[7px] px-4 py-2 font-medium transition-colors cursor-pointer"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Builder Split */}
        <div className="mt-10 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          {/* App Whitelist Selector */}
          <div className="t3-tile p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 style={{ color: "var(--fg)" }} className="text-[15px] font-semibold">
                  {isHe
                    ? "1. אילו אפליקציות יישארו פתוחות במכשיר?"
                    : "1. Which apps stay allowed on your phone?"}
                </h3>
                <p style={{ color: "var(--fg-dim)" }} className="mt-0.5 text-[12px]">
                  {isHe
                    ? "כל שאר האפליקציות (YouTube, TikTok, Instagram וכו') ייעלמו או ייחסמו."
                    : "All other apps (YouTube, TikTok, Instagram, etc.) will be hidden or blocked."}
                </p>
              </div>
              <span
                style={{ color: "var(--ok)" }}
                className="shrink-0 font-mono text-[12px] font-medium"
              >
                {selectedIds.length} {isHe ? "נבחרו" : "selected"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ESSENTIAL_APPS.map((app) => {
                const checked = selectedIds.includes(app.id);
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => toggleApp(app.id)}
                    style={{
                      backgroundColor: checked ? "var(--bg-subtle)" : "var(--bg-elev)",
                      borderColor: checked ? "var(--brand)" : "var(--border)",
                      color: checked ? "var(--fg)" : "var(--fg-muted)",
                    }}
                    className="flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 text-start text-[12px] font-medium transition-colors cursor-pointer"
                  >
                    <span className="truncate">{isHe ? app.nameHe : app.nameEn}</span>
                    <span
                      style={{
                        backgroundColor: checked ? "var(--brand)" : "transparent",
                        borderColor: checked ? "var(--brand)" : "var(--border-strong)",
                        color: "var(--brand-fg)",
                      }}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border"
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hardening Locks + Download Card */}
          <div className="t3-tile flex flex-col justify-between p-6">
            <div>
              <h3 style={{ color: "var(--fg)" }} className="text-[15px] font-semibold">
                {isHe ? "2. רמת הנעילה והסינון" : "2. Protection & Lock Rules"}
              </h3>

              <div
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-elev)" }}
                className="mt-4 divide-y divide-[var(--border)] overflow-hidden rounded-[8px] border text-[13px]"
              >
                {[
                  {
                    label: isHe
                      ? "העלמת App Store / Play Store (ללא התקנת אפליקציות)"
                      : "Hide App Store / Play Store (no new installs)",
                    value: hideAppStore,
                    toggle: () => setHideAppStore((v) => !v),
                  },
                  {
                    label: isHe
                      ? "חסימת תמונות בגוגל + YouTube + TikTok + Instagram"
                      : "Block Google Images + YouTube + TikTok + Instagram",
                    value: blockGoogleImages,
                    toggle: () => setBlockGoogleImages((v) => !v),
                  },
                  {
                    label:
                      platform === "android"
                        ? isHe
                          ? "חסימת לשונית ערוצים ב-WhatsApp (שומר הודעות)"
                          : "Block WhatsApp Channels tab (keeps chats)"
                        : isHe
                          ? "DNS מוצפן קבוע (SafeSearch כפוי בכל האפליקציות)"
                          : "Enforced Encrypted DNS (SafeSearch everywhere)",
                    value: blockWhatsAppChannels,
                    toggle: () => setBlockWhatsAppChannels((v) => !v),
                  },
                  {
                    label: isHe
                      ? "נעילת הסרה (מצב Supervised / Device Owner)"
                      : "Lock profile removal (Supervised / Device Owner)",
                    value: lockRemoval,
                    toggle: () => setLockRemoval((v) => !v),
                  },
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.toggle}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-start cursor-pointer"
                  >
                    <span style={{ color: "var(--fg)" }}>{row.label}</span>
                    <span
                      style={{
                        backgroundColor: row.value ? "var(--brand)" : "var(--dot)",
                      }}
                      className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        row.value ? "justify-end" : "justify-start"
                      }`}
                    >
                      <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                ))}
              </div>

              {lockRemoval && (
                <div className="mt-4">
                  <label
                    style={{ color: "var(--fg-muted)" }}
                    className="mb-1.5 flex items-center gap-1.5 text-[12px]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>
                      {isHe
                        ? "קוד שותף / הורה להסרה (אופציונלי, 4+ ספרות):"
                        : "Guardian removal PIN (optional, 4+ digits):"}
                    </span>
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={guardianPin}
                    onChange={(e) => setGuardianPin(e.target.value)}
                    placeholder="e.g. 482910"
                    style={{
                      backgroundColor: "var(--bg-elev)",
                      borderColor: "var(--border)",
                      color: "var(--fg)",
                    }}
                    className="w-full rounded-[8px] border px-3 py-2 font-mono text-[13px] outline-none focus:border-[var(--brand)]"
                  />
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] pt-5">
              <button
                type="button"
                onClick={() => setShowRaw((v) => !v)}
                className="t3-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] cursor-pointer"
              >
                <Code2 className="h-4 w-4" />
                <span>
                  {showRaw
                    ? isHe
                      ? "הסתר קובץ"
                      : "Hide file"
                    : isHe
                      ? "תצוגת הקובץ"
                      : "Inspect file"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="t3-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[14px] cursor-pointer"
              >
                {downloaded ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>{isHe ? "הפרופיל ירד!" : "Profile Downloaded!"}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>
                      {platform === "ios"
                        ? isHe
                          ? "הורד פרופיל לאייפון (.mobileconfig)"
                          : "Download iPhone Profile (.mobileconfig)"
                        : isHe
                          ? "הורד הגדרות לאנדרואיד (.json)"
                          : "Download Android Policy (.json)"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Optional Live XML / JSON Inspector */}
        {showRaw && (
          <div className="t3-tile mt-4 overflow-hidden">
            <div
              dir="ltr"
              style={{ borderBottom: "1px solid var(--border)", color: "var(--fg-dim)" }}
              className="px-4 py-2.5 font-mono text-[11px]"
            >
              {platform === "ios"
                ? "shomer-iphone-protection.mobileconfig (Apple Configuration Profile XML)"
                : "shomer-android-policy.json (Android Device Owner Policy)"}
            </div>
            <pre
              dir="ltr"
              style={{ color: "var(--fg-muted)" }}
              className="max-h-80 overflow-auto p-4 font-mono text-[11px] leading-relaxed"
            >
              {generatedOutput}
            </pre>
          </div>
        )}

        {/* Direct No-App-Store Install Steps */}
        <div
          style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-elev)" }}
          className="mt-5 grid gap-4 rounded-[12px] border p-5 sm:grid-cols-3"
        >
          {(platform === "ios"
            ? isHe
              ? [
                  {
                    n: "01",
                    t: "הורדה ישירה לאייפון",
                    d: "לחץ על כפתור ההורדה ואשר הורדת פרופיל תצורה (ללא App Store).",
                  },
                  {
                    n: "02",
                    t: "התקנה ב-30 שניות (DNS)",
                    d: "הגדרות ← פרופיל הורד ← התקן. מפעיל מיד סינון DNS מוצפן.",
                  },
                  {
                    n: "03",
                    t: "נעילה הרמטית (Supervised)",
                    d: "להסתרת App Store ורשימה לבנה מלאה: טען את הפרופיל דרך Apple Configurator.",
                  },
                ]
              : [
                  {
                    n: "01",
                    t: "Direct Download on iPhone",
                    d: "Tap Download and allow the configuration profile — no App Store needed.",
                  },
                  {
                    n: "02",
                    t: "30-Second DNS Install",
                    d: "Settings → Profile Downloaded → Install for instant encrypted DNS filtering.",
                  },
                  {
                    n: "03",
                    t: "Full App Whitelist (Supervised)",
                    d: "To hide App Store and lock removal, apply this profile via Apple Configurator.",
                  },
                ]
            : isHe
              ? [
                  {
                    n: "01",
                    t: "התקנה ישירה (APK)",
                    d: "מורידים ישירות מהאתר ללא תלות ב-Google Play.",
                  },
                  {
                    n: "02",
                    t: "הענקת הרשאות מקומיות",
                    d: "מאשרים VPN מקומי ונגישות (לחסימת לשונית הערוצים ב-WhatsApp).",
                  },
                  {
                    n: "03",
                    t: "נעילת Device Owner",
                    d: "מפעילים מצב Device Owner פעם אחת לנעילת Play Store ומניעת הסרה.",
                  },
                ]
              : [
                  {
                    n: "01",
                    t: "Direct APK Download",
                    d: "Install directly from the website with zero Google Play dependency.",
                  },
                  {
                    n: "02",
                    t: "Grant Local Permissions",
                    d: "Enable on-device VPN and Accessibility (for WhatsApp Channels guard).",
                  },
                  {
                    n: "03",
                    t: "Lock with Device Owner",
                    d: "Apply Device Owner once to hide Play Store and block unauthorized uninstall.",
                  },
                ]
          ).map((step) => (
            <div key={step.n} className="flex items-start gap-3">
              <span
                dir="ltr"
                style={{ color: "var(--brand)" }}
                className="font-mono text-[12px] font-semibold"
              >
                {step.n}
              </span>
              <div>
                <div style={{ color: "var(--fg)" }} className="text-[13px] font-semibold">
                  {step.t}
                </div>
                <p style={{ color: "var(--fg-muted)" }} className="mt-1 text-[12px] leading-relaxed">
                  {step.d}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
