"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Check, Download, Shield } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useDetectedOsName } from "@/lib/detect-os";
import { WINDOWS_INSTALLER_URL } from "@/lib/downloads";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function OpenSourceBand() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const osName = useDetectedOsName();

  const points = isHe
    ? [
        {
          lead: "פשוט לכל אחד.",
          body: "בלי רקע טכני — מורידים, בוחרים רמת הגנה ומפעילים תוך דקה.",
        },
        {
          lead: "הפרטיות נשארת בבית.",
          body: "היסטוריית הגלישה והחיפושים לא עולים לענן. הכל נשאר רק אצלכם.",
        },
        {
          lead: "חינם, בלי אותיות קטנות.",
          body: "קוד פתוח למען הקהילה — בלי מנוי חודשי, בלי פרסומות ובלי כרטיס אשראי.",
        },
      ]
    : [
        {
          lead: "Simple for anyone.",
          body: "No technical background needed — download, pick a level, and you're set.",
        },
        {
          lead: "Privacy stays home.",
          body: "Browsing history and searches never touch our servers. Everything stays on your device.",
        },
        {
          lead: "Free, no strings attached.",
          body: "Open source for the community — no subscriptions, no ads, and no credit card.",
        },
      ];

  const steps = isHe
    ? [
        {
          step: "01",
          title: "מורידים למחשב או לטלפון",
          desc: "מתקין קליל או פרופיל מהיר — הכל מוכן בפחות מדקה.",
        },
        {
          step: "02",
          title: "בוחרים את רמת ההגנה",
          desc: "מחליטים בפשטות מה פתוח ומה חסום: אפליקציות, חיפוש ואתרים.",
        },
        {
          step: "03",
          title: "נועלים וממשיכים בשגרה",
          desc: "קוד שותף או השהיית זמן — ומכאן ההגנה עובדת בשקט ברקע.",
        },
      ]
    : [
        {
          step: "01",
          title: "Install on your phone or computer",
          desc: "A lightweight installer or instant profile — ready in under a minute.",
        },
        {
          step: "02",
          title: "Choose your protection level",
          desc: "Decide what stays open and what stays blocked across apps, search, and sites.",
        },
        {
          step: "03",
          title: "Lock it and move on",
          desc: "Set a Guardian PIN or Time-Delay — protection runs quietly from there.",
        },
      ];

  return (
    <section
      id="open-source"
      style={{ borderTop: "1px solid var(--border)" }}
      className="relative overflow-hidden py-20 sm:py-24"
    >
      <div className="astra-ambient-hero pointer-events-none absolute inset-0 opacity-75" />

      <div className="relative z-10 mx-auto max-w-[1240px] px-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          className="mx-auto mb-12 max-w-[680px] text-center"
        >
          <span
            style={{ color: "var(--brand)" }}
            className="font-mono text-[12px] font-medium tracking-widest uppercase"
          >
            {isHe ? "קוד פתוח · פרטיות מלאה" : "OPEN SOURCE · TOTAL PRIVACY"}
          </span>
          <h2
            style={{
              fontSize: "clamp(30px, 3.8vw, 46px)",
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: "var(--fg)",
            }}
            className="mt-2 font-semibold"
          >
            {isHe
              ? "שקוף, נקי ופשוט להתחיל."
              : "Transparent, clean, and effortless."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mx-auto mt-3.5 max-w-[540px] text-[15.5px] leading-relaxed"
          >
            {isHe
              ? "הגנה מודרנית לבית שמכבדת את הפרטיות שלכם ומשאירה אתכם בשליטה מלאה — מהרגע הראשון."
              : "Modern home protection that respects your privacy and keeps you in full control — from minute one."}
          </p>
        </motion.div>

        {/* 1.25fr : 1fr Architectural Split */}
        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          {/* Step-by-step Quick Setup Preview */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="astra-surface flex flex-col justify-between overflow-hidden"
          >
            <div>
              <div
                dir="ltr"
                style={{
                  borderBottom: "1px solid var(--border)",
                  backgroundColor: "var(--bg-subtle)",
                }}
                className="relative flex items-center px-5 py-3.5"
              >
                <div className="flex items-center gap-1.5">
                  <span style={{ backgroundColor: "var(--dot)" }} className="h-2.5 w-2.5 rounded-full" />
                  <span style={{ backgroundColor: "var(--dot)" }} className="h-2.5 w-2.5 rounded-full" />
                  <span style={{ backgroundColor: "var(--dot)" }} className="h-2.5 w-2.5 rounded-full" />
                </div>
                <span
                  style={{ color: "var(--fg-dim)" }}
                  className="mx-auto font-mono text-[12px] tracking-tight"
                >
                  {isHe ? "התקנה ב-3 צעדים" : "3-Step Setup"}
                </span>
              </div>

              <div className="divide-y divide-[var(--border)] px-3 py-2 sm:px-5 sm:py-3">
                {steps.map((item) => (
                  <div key={item.step} className="flex items-start gap-4 px-3 py-5">
                    <span
                      dir="ltr"
                      style={{
                        color: "var(--brand)",
                        borderColor: "color-mix(in srgb, var(--brand) 22%, transparent)",
                        backgroundColor: "var(--brand-soft)",
                      }}
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-[11px] font-semibold"
                    >
                      {item.step}
                    </span>
                    <div>
                      <div
                        style={{ color: "var(--fg)" }}
                        className="text-[15px] font-semibold tracking-[-0.01em]"
                      >
                        {item.title}
                      </div>
                      <div
                        style={{ color: "var(--fg-muted)" }}
                        className="mt-1 text-[13.5px] leading-relaxed"
                      >
                        {item.desc}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Closing Value & Dual CTA Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
            className="astra-surface flex flex-col justify-between gap-8 p-7 sm:p-8"
          >
            <div>
              <div className="mb-6 flex items-center gap-3">
                <span
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                    borderColor: "color-mix(in srgb, var(--brand) 20%, transparent)",
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border"
                >
                  <Shield className="h-4 w-4" />
                </span>
                <span
                  style={{ color: "var(--fg)" }}
                  className="font-display text-[16px] font-semibold tracking-[-0.01em]"
                >
                  {isHe ? (
                    <>
                      ההתחייבות של שומר
                      <span style={{ color: "var(--brand-plus)" }}>+</span>
                    </>
                  ) : (
                    <>
                      The Shomer
                      <span style={{ color: "var(--brand-plus)" }}>+</span> Promise
                    </>
                  )}
                </span>
              </div>

              <ul className="space-y-4.5">
                {points.map((pt) => (
                  <li key={pt.lead} className="flex items-start gap-3 text-[14.5px] leading-relaxed">
                    <span
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand)",
                      }}
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                    >
                      <Check className="h-3 w-3 stroke-[2.6]" />
                    </span>
                    <span style={{ color: "var(--fg-muted)" }}>
                      <strong style={{ color: "var(--fg)" }} className="font-semibold">
                        {pt.lead}
                      </strong>{" "}
                      {pt.body}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              style={{ borderTop: "1px solid var(--border)" }}
              className="flex flex-wrap items-center justify-end gap-3 pt-6"
            >
              <Link
                href="/dashboard"
                className="t3-btn-ghost inline-flex items-center gap-1.5 px-4 py-2.5 text-[14px]"
              >
                <span>{isHe ? "החשבון המשפחתי" : "Open Dashboard"}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>

              {osName === "Windows" ? (
                <a
                  href={WINDOWS_INSTALLER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="t3-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[14px]"
                >
                  <Download className="h-4 w-4" />
                  <span>{isHe ? "הורדה חינם ל-Windows" : "Download for Windows"}</span>
                </a>
              ) : (
                <a
                  href="#platforms"
                  className="t3-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[14px]"
                >
                  <Download className="h-4 w-4" />
                  <span>{isHe ? "הורדה חינם" : "Free Download"}</span>
                </a>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
