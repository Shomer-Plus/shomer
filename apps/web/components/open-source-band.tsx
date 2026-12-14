"use client";

import React from "react";
import { ArrowUpRight, Check, Download } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

export function OpenSourceBand() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  const points = isHe
    ? [
        {
          lead: "פשוט להתקנה לכל אחד.",
          body: "לא צריך להבין בטכנולוגיה — מורידים, בוחרים רמת הגנה ומפעילים תוך דקה.",
        },
        {
          lead: "פרטיות מלאה על המכשיר.",
          body: "אף חברה לא רואה מה חיפשת או איפה גלשת. הכל נשאר אצלך בבית.",
        },
        {
          lead: "חינם לגמרי, בלי אותיות קטנות.",
          body: "תרומה פתוחה לקהילה — בלי מנוי חודשי, בלי פרסומות ובלי כרטיס אשראי.",
        },
      ]
    : [
        {
          lead: "Simple for anyone to set up.",
          body: "No technical background needed — download, pick your protection level, and turn it on in a minute.",
        },
        {
          lead: "100% private on your device.",
          body: "No company sees your browsing history or searches. Everything stays right on your device.",
        },
        {
          lead: "Completely free, no strings attached.",
          body: "Built for the community — no monthly subscriptions, no ads, and no credit card required.",
        },
      ];

  return (
    <section
      id="open-source"
      style={{ borderTop: "1px solid var(--border)" }}
      className="py-20"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="mx-auto mb-10 max-w-[680px] text-center">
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
              ? "שקוף, נקי ופשוט לשימוש."
              : "Transparent, clean, and effortless to use."}
          </h2>
        </div>

        {/* 1.25fr : 1fr Split */}
        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          {/* Step-by-step Quick Setup Preview */}
          <div className="t3-tile overflow-hidden">
            <div
              dir="ltr"
              style={{ borderBottom: "1px solid var(--border)" }}
              className="relative flex items-center px-4 py-3"
            >
              <div className="flex items-center gap-1.5">
                <span style={{ backgroundColor: "var(--dot)" }} className="h-2.5 w-2.5 rounded-full" />
                <span style={{ backgroundColor: "var(--dot)" }} className="h-2.5 w-2.5 rounded-full" />
                <span style={{ backgroundColor: "var(--dot)" }} className="h-2.5 w-2.5 rounded-full" />
              </div>
              <span
                style={{ color: "var(--fg-dim)" }}
                className="mx-auto font-mono text-[12px]"
              >
                {isHe ? "התקנה ב-3 צעדים" : "3-Step Setup"}
              </span>
            </div>

            <div className="divide-y divide-[var(--border)] p-2 sm:p-4">
              {(isHe
                ? [
                    {
                      step: "01",
                      title: "מורידים למחשב או לטלפון (iPhone / Android)",
                      desc: "קובץ התקנה קטן או פרופיל מהיר — לוקח פחות מדקה.",
                    },
                    {
                      step: "02",
                      title: "בוחרים רמת הגנה (כשר / משפחתי / מיקוד)",
                      desc: "מחליטים מה פתוח ומה חסום: WhatsApp, Google, אפליקציות ואתרים.",
                    },
                    {
                      step: "03",
                      title: "נועלים עם קוד שותף או השהיית זמן",
                      desc: "מעכשיו ההגנה רצה בשקט ברקע ולא ניתנת לביטול רגעי.",
                    },
                  ]
                : [
                    {
                      step: "01",
                      title: "Install on your phone (iPhone / Android) or computer",
                      desc: "A tiny installer or instant iOS profile — takes under a minute.",
                    },
                    {
                      step: "02",
                      title: "Choose your protection level (Full / Family / Focus)",
                      desc: "Decide exactly what stays open: WhatsApp, Google, apps, and websites.",
                    },
                    {
                      step: "03",
                      title: "Lock with a Guardian PIN or Time-Delay",
                      desc: "Protection runs silently on-device and resists impulsive removal.",
                    },
                  ]
              ).map((item) => (
                <div key={item.step} className="flex items-start gap-4 px-4 py-4">
                  <span
                    dir="ltr"
                    style={{
                      color: "var(--brand)",
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg-elev)",
                    }}
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-semibold"
                  >
                    {item.step}
                  </span>
                  <div>
                    <div style={{ color: "var(--fg)" }} className="text-[14px] font-medium">
                      {item.title}
                    </div>
                    <div style={{ color: "var(--fg-muted)" }} className="mt-1 text-[13px] leading-relaxed">
                      {item.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right/Left Value Card with buttons pushed cleanly to the left */}
          <div className="t3-tile flex flex-col justify-between gap-8 p-7 sm:p-8">
            <ul className="space-y-4">
              {points.map((pt) => (
                <li key={pt.lead} className="flex items-start gap-2.5 text-[15px] leading-relaxed">
                  <Check
                    className="mt-1 h-4 w-4 shrink-0"
                    style={{ color: "var(--ok)" }}
                  />
                  <span style={{ color: "var(--fg-muted)" }}>
                    <strong style={{ color: "var(--fg)" }} className="font-semibold">
                      {pt.lead}
                    </strong>{" "}
                    {pt.body}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] pt-6">
              <a
                href="#simulator"
                style={{ color: "var(--fg-muted)" }}
                className="inline-flex items-center gap-1 px-2 py-2 text-[14px] hover:text-[var(--fg)]"
              >
                <span>{isHe ? "ייצוא קובץ הגדרות" : "Export config"}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="#platforms"
                className="t3-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-[14px]"
              >
                <Download className="h-4 w-4" />
                <span>{isHe ? "הורדה חינם" : "Free Download"}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
