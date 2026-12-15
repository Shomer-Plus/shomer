"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check, Minus } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

interface ComparisonRow {
  id: string;
  labelHe: string;
  labelEn: string;
  shomerHe: React.ReactNode;
  shomerEn: React.ReactNode;
  commercialHe: string;
  commercialEn: string;
}

const ROWS: ComparisonRow[] = [
  {
    id: "price",
    labelHe: "מחיר חודשי",
    labelEn: "Monthly price",
    shomerHe: "₪0 לתמיד",
    shomerEn: "$0 forever",
    commercialHe: "₪40–80 בחודש",
    commercialEn: "$10–20 / mo",
  },
  {
    id: "privacy",
    labelHe: "פרטיות והיסטוריית גלישה",
    labelEn: "Privacy & history",
    shomerHe: "נשארת רק על המכשיר — אפס בענן",
    shomerEn: "Stays on-device — zero cloud logs",
    commercialHe: "עוברת דרך שרתי החברה",
    commercialEn: "Routed through third-party servers",
  },
  {
    id: "latency",
    labelHe: "מהירות גלישה",
    labelEn: "Browsing speed",
    shomerHe: (
      <>
        <span dir="ltr" className="inline-block tabular-nums">
          &lt; 1ms
        </span>{" "}
        סינון מקומי, בלי האטה
      </>
    ),
    shomerEn: (
      <>
        <span dir="ltr" className="inline-block tabular-nums">
          &lt; 1ms
        </span>{" "}
        local filtering
      </>
    ),
    commercialHe: "שרת פרוקסי שמאט את הגלישה",
    commercialEn: "Remote proxy hop",
  },
  {
    id: "safety",
    labelHe: "בטיחות רשת",
    labelEn: "Network safety",
    shomerHe: "כפתור חירום שמחזיר הכל בלחיצה",
    shomerEn: "1-click Emergency Reset & anti-lockout",
    commercialHe: "דורש פנייה לתמיכה",
    commercialEn: "Requires tech support",
  },
  {
    id: "transparency",
    labelHe: "שקיפות וקוד",
    labelEn: "Transparency",
    shomerHe: "100% קוד פתוח + אימות SHA-256",
    shomerEn: "100% open source + SHA-256 verified",
    commercialHe: "קוד סגור",
    commercialEn: "Closed source",
  },
];

export function ComparisonSection() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  return (
    <section
      id="compare"
      style={{ borderTop: "1px solid var(--border)" }}
      className="scroll-mt-20 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          className="mx-auto mb-12 max-w-[660px] text-center"
        >
          <span
            style={{ color: "var(--brand)" }}
            className="font-mono text-[12px] font-medium tracking-widest uppercase"
          >
            {isHe ? "השוואה ישירה" : "SIDE BY SIDE"}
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
            {isHe ? (
              <>
                למה שומר<span style={{ color: "var(--brand-plus)" }}>+</span>?
              </>
            ) : (
              <>
                Why Shomer<span style={{ color: "var(--brand-plus)" }}>+</span>?
              </>
            )}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mx-auto mt-3.5 max-w-[540px] text-[15.5px] leading-relaxed"
          >
            {isHe
              ? "הגנה מודרנית שרצה ישירות על המכשיר — בלי דמי מנוי, בלי שרתים בדרך ובלי קופסאות שחורות."
              : "Modern protection that runs directly on your device — no monthly fees, no middleman servers, and no black boxes."}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, delay: 0.06, ease: EASE_OUT }}
          className="astra-surface mx-auto max-w-[960px] overflow-hidden"
        >
          {/* Header Row */}
          <div
            style={{ borderBottom: "1px solid var(--border)" }}
            className="hidden md:grid md:grid-cols-[1.05fr_1.25fr_1fr]"
          >
            <div
              style={{ color: "var(--fg-dim)" }}
              className="flex items-center px-6 py-4 font-mono text-[11px] font-medium tracking-wider uppercase"
            >
              {isHe ? "מה משווים" : "Feature"}
            </div>
            <div
              style={{
                backgroundColor: "var(--brand-soft)",
                borderInlineStart: "1px solid var(--border)",
                boxShadow: "inset 0 2px 0 0 var(--brand)",
              }}
              className="flex items-center gap-2.5 px-6 py-4"
            >
              <span
                style={{
                  backgroundColor: "var(--brand-plus)",
                  boxShadow: "0 0 10px color-mix(in srgb, var(--brand-plus) 55%, transparent)",
                }}
                className="h-2 w-2 rounded-full"
              />
              <span
                style={{ color: "var(--fg)" }}
                className="font-display text-[14.5px] font-semibold tracking-[-0.01em]"
              >
                {isHe ? "שומר" : "Shomer"}
                <span style={{ color: "var(--brand-plus)" }}>+</span>
              </span>
            </div>
            <div
              style={{
                color: "var(--fg-dim)",
                borderInlineStart: "1px solid var(--border)",
              }}
              className="flex items-center px-6 py-4 text-[13.5px] font-medium"
            >
              {isHe ? "סינון מסחרי רגיל" : "Commercial Filters"}
            </div>
          </div>

          {/* Comparison Rows */}
          <div className="divide-y divide-[var(--border)]">
            {ROWS.map((row, idx) => (
              <motion.div
                key={row.id}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.4,
                  delay: Math.min(idx * 0.05, 0.25),
                  ease: EASE_OUT,
                }}
                className="grid grid-cols-1 transition-colors hover:bg-[var(--bg-subtle)] md:grid-cols-[1.05fr_1.25fr_1fr]"
              >
                {/* Criterion */}
                <div className="flex items-center px-5 pt-4 pb-2 md:px-6 md:py-4.5">
                  <span
                    style={{ color: "var(--fg)" }}
                    className="text-[14px] font-medium"
                  >
                    {isHe ? row.labelHe : row.labelEn}
                  </span>
                </div>

                {/* Shomer+ Value */}
                <div
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--brand) 6%, transparent)",
                  }}
                  className="flex items-center gap-3 px-5 py-3 md:border-s md:border-[var(--border)] md:px-6 md:py-4.5"
                >
                  <span
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                  >
                    <Check className="h-3 w-3 stroke-[2.6]" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span
                      style={{ color: "var(--fg-dim)" }}
                      className="text-[11px] font-medium md:hidden"
                    >
                      {isHe ? "שומר" : "Shomer"}
                      <span style={{ color: "var(--brand-plus)" }}>+</span>
                    </span>
                    <span
                      style={{ color: "var(--fg)" }}
                      className="text-[14px] font-semibold"
                    >
                      {isHe ? row.shomerHe : row.shomerEn}
                    </span>
                  </div>
                </div>

                {/* Commercial Filter Value */}
                <div className="flex items-center gap-3 px-5 pt-2.5 pb-4 md:border-s md:border-[var(--border)] md:px-6 md:py-4.5">
                  <span
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      color: "var(--fg-dim)",
                    }}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                  >
                    <Minus className="h-3 w-3" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span
                      style={{ color: "var(--fg-dim)" }}
                      className="text-[11px] font-medium md:hidden"
                    >
                      {isHe ? "סינון מסחרי רגיל" : "Commercial Filters"}
                    </span>
                    <span
                      style={{ color: "var(--fg-muted)" }}
                      className="text-[13.5px]"
                    >
                      {isHe ? row.commercialHe : row.commercialEn}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
