"use client";

import React from "react";
import Link from "next/link";
import { Check, Download, HeartHandshake } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

export function PricingTransparency() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  return (
    <section
      id="pricing"
      style={{ borderTop: "1px solid var(--border)" }}
      className="scroll-mt-20 py-20"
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
            {isHe ? "חינם לתמיד. שקוף מהרגע הראשון." : "Free forever. Transparent from day one."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 text-[17px] leading-[1.55]"
          >
            {isHe
              ? "הגנה על הבית לא צריכה לעלות מאות שקלים בהתקנה או דמי מנוי בכל חודש. כל הכלים של שומר חינמיים לגמרי — ומי שרוצה עזרה אישית בהגדרת אייפון, יכול לבקש ליווי."
              : "Protecting your home shouldn't cost steep setup fees or monthly paywalls. Everything in Shomer is free forever — with optional 1-on-1 help if you want hands-on iPhone setup."}
          </p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-2">
          {/* Free Forever */}
          <div className="t3-tile flex flex-col justify-between p-7">
            <div>
              <div className="flex items-baseline justify-between">
                <h3 style={{ color: "var(--fg)" }} className="text-lg font-semibold">
                  {isHe ? "התקנה עצמית" : "Self-Setup"}
                </h3>
                <span
                  dir="ltr"
                  style={{ color: "var(--ok)" }}
                  className="font-display text-2xl font-bold"
                >
                  {isHe ? "₪0" : "$0"}
                </span>
              </div>
              <p style={{ color: "var(--fg-muted)" }} className="mt-2 text-[13.5px]">
                {isHe
                  ? "כל היכולות המלאות — חינם לתמיד וללא הגבלת מכשירים."
                  : "Every feature included — free forever with unlimited devices."}
              </p>
              <ul className="mt-6 space-y-2.5 text-[13.5px]" style={{ color: "var(--fg-muted)" }}>
                {(isHe
                  ? [
                      "הורדה מלאה ל-iPhone, Android, Windows, macOS ו-Linux",
                      "חשבון משפחתי אחד עם סנכרון חוקים ושמירה מקומית",
                      "נעילת Guardian PIN והשהיית זמן נגד ביטול רגעי",
                      "היסטוריית הגלישה נשארת רק אצלכם — 0% מעקב",
                    ]
                  : [
                      "Full downloads for iPhone, Android, Windows, macOS & Linux",
                      "One family account with local-cache policy sync",
                      "Guardian PIN & Time-Delay lock against impulsive bypasses",
                      "Zero tracking and zero cloud browsing history",
                    ]
                ).map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--ok)" }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-7">
              <Link
                href="/dashboard"
                className="t3-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-[14px]"
              >
                <Download className="h-4 w-4" />
                <span>{isHe ? "פתיחת חשבון משפחתי חינם" : "Open Free Family Account"}</span>
              </Link>
            </div>
          </div>

          {/* Optional Guided iPhone Setup / Community Support */}
          <div className="t3-tile flex flex-col justify-between p-7">
            <div>
              <div className="flex items-baseline justify-between">
                <h3 style={{ color: "var(--fg)" }} className="text-lg font-semibold">
                  {isHe ? "ליווי אישי לאייפון ותמיכה" : "Guided iPhone Setup"}
                </h3>
                <span
                  style={{ color: "var(--fg-muted)" }}
                  className="font-mono text-[12px]"
                >
                  {isHe ? "אופציונלי" : "Optional"}
                </span>
              </div>
              <p style={{ color: "var(--fg-muted)" }} className="mt-2 text-[13.5px]">
                {isHe
                  ? "למי שמעדיף עזרה אישית בהעברת האייפון למצב Supervised או רוצה לתמוך בהמשך הפיתוח."
                  : "For families who want hands-on help with iPhone Supervised Mode or want to support ongoing development."}
              </p>
              <ul className="mt-6 space-y-2.5 text-[13.5px]" style={{ color: "var(--fg-muted)" }}>
                {(isHe
                  ? [
                      "עזרה אישית צעד-אחר-צעד בהגדרת iPhone במצב Supervised",
                      "התאמת אפליקציות עסקיות ויומיומיות (בנקים, Waze, WhatsApp)",
                      "תמיכה ישירה בהמשך תחזוקת הרשימות ועדכוני המערכת",
                    ]
                  : [
                      "1-on-1 walkthrough for setting up iPhone Supervised Mode",
                      "Custom setup for work and daily apps (banking, Waze, WhatsApp)",
                      "Directly funds ongoing filter lists and OS compatibility updates",
                    ]
                ).map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--ok)" }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-7">
              <Link
                href="/#platforms"
                className="t3-btn-ghost flex w-full items-center justify-center gap-2 py-2.5 text-[14px]"
              >
                <HeartHandshake className="h-4 w-4" />
                <span>{isHe ? "בחירת מכשיר והתחלה בחינם" : "Pick a Device & Start Free"}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
