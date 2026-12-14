"use client";

import React from "react";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

export function LockWorkflowSection() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  const lockedItems = [
    {
      name: "WhatsApp Channels & Discover",
      meta: isHe ? "הודעות וקבוצות נשארים פתוחים" : "Chats & groups stay open",
      tag: isHe ? "חסום" : "Blocked",
    },
    {
      name: "Google Search (SafeSearch VIP)",
      meta: isHe ? "תוצאות נקיות וכשרות בלבד" : "Clean results only",
      tag: isHe ? "כפוי" : "Enforced",
    },
    {
      name: "Play Store / App Store",
      meta: isHe ? "התקנת אפליקציה באישור שותף" : "Guardian approval required",
      tag: isHe ? "נעול" : "Locked",
    },
  ];

  const checklist = isHe
    ? [
        "חסימת ערוצים ב-WhatsApp תוך שמירה על הודעות, שיחות וקבוצות",
        "חיפוש Google ו-YouTube נעולים למצב בטוח בלי פענוח SSL פולשני",
        "נעילת התקנת אפליקציות והסרת שומר דרך Android Device Owner ו-iOS MDM",
        "נעילת שותף (Guardian PIN) או השהיית זמן (24–72 שעות) נגד עקיפה רגעית",
      ]
    : [
        "Block WhatsApp Channels while keeping chats, calls, and groups working",
        "Lock Google & YouTube to strict SafeSearch without intrusive SSL MITM",
        "Lock App Store installs and uninstall via Android Device Owner & iOS MDM",
        "Guardian PIN or 24–72h Time-Delay lock to prevent impulsive bypasses",
      ];

  return (
    <section
      id="lock"
      style={{ borderTop: "1px solid var(--border)" }}
      className="py-20"
    >
      <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        {/* Visual Column (exact t3.codes .sec-git card + connector + inverted pill) */}
        <div className="flex flex-col items-center">
          <div className="t3-tile w-full p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-medium">
                <ShieldCheck className="h-4 w-4" style={{ color: "var(--ok)" }} />
                <span>
                  {isHe ? "פרופיל הגנה מלא (כשר / משפחתי)" : "Full Protection Profile"}
                </span>
              </div>
              <span
                style={{ color: "var(--ok)" }}
                className="font-mono text-[12px] font-medium"
              >
                {isHe ? "פעיל" : "Ready"}
              </span>
            </div>

            <div
              dir="ltr"
              style={{ color: "var(--fg-dim)" }}
              className="mt-2 font-mono text-[12px]"
            >
              device-owner → locked · 420k domains · 0 cloud
            </div>

            {/* Inner hairline-divided list */}
            <div
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg-elev)",
              }}
              className="mt-4 divide-y divide-[var(--border)] overflow-hidden rounded-[8px] border"
            >
              {lockedItems.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div dir="ltr" className="truncate font-mono text-[12px]">
                      {item.name}
                    </div>
                    <div style={{ color: "var(--fg-dim)" }} className="text-[11px]">
                      {item.meta}
                    </div>
                  </div>
                  <span
                    style={{ color: "var(--ok)" }}
                    className="shrink-0 font-mono text-[11px]"
                  >
                    {item.tag}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <a
                href="#simulator"
                className="t3-btn-ghost px-3 py-1.5 text-[12px]"
              >
                {isHe ? "התאם קטגוריות" : "Edit policy"}
              </a>
              <a
                href="#open-source"
                className="t3-btn-ghost px-3 py-1.5 text-[12px]"
              >
                {isHe ? "בדוק קוד נעילה" : "Audit lock code"}
              </a>
            </div>
          </div>

          {/* Minimal Vertical Connector Trail -> High-Contrast Inverted Button */}
          <div className="flex flex-col items-center">
            <span
              style={{ backgroundColor: "var(--border-strong)" }}
              className="mt-1 h-2 w-2 rounded-full"
            />
            <span
              style={{ backgroundColor: "var(--border-strong)" }}
              className="h-7 w-px"
            />
            <div
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
              }}
              className="inline-flex items-center gap-3 rounded-[10px] px-5 py-3 text-[14px] font-semibold shadow-sm"
            >
              <Lock className="h-4 w-4" />
              <span>
                {isHe ? "נעול עם Guardian PIN" : "Locked with Guardian PIN"}
              </span>
              <span
                dir="ltr"
                className="rounded-[5px] border border-current/20 px-1.5 py-0.5 font-mono text-[11px] opacity-75"
              >
                48h
              </span>
            </div>
          </div>
        </div>

        {/* Copy Column */}
        <div>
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
              ? "נעילה אחת. אפס עקיפות ברגע של חולשה."
              : "One lock. Zero impulse bypasses."}
          </h2>

          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 text-[17px] leading-[1.55]"
          >
            {isHe
              ? "התחושה המוגנת של סינון מלא לטלפון ולמחשב — בלי דלתות אחוריות סודיות ובלי מנוי חודשי. אתה בוחר מי מחזיק את מפתח השינוי."
              : "The peace of mind of a fully managed phone and desktop filter — with transparent, opt-in locks and zero monthly bills."}
          </p>

          <ul className="mt-7 space-y-3">
            {checklist.map((line) => (
              <li
                key={line}
                style={{ color: "var(--fg-muted)" }}
                className="flex items-start gap-2.5 text-[15px] leading-relaxed"
              >
                <Check
                  className="mt-1 h-4 w-4 shrink-0"
                  style={{ color: "var(--ok)" }}
                />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
