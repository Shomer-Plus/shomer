"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { Cpu, HeartHandshake, Layers } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function EditorialShowcase() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  const metrics = isHe
    ? [
        {
          icon: Cpu,
          value: "< 1ms",
          label: "בלי להאט את הגלישה",
          detail: "הסינון רץ ישירות על המכשיר — בלי פרוקסי איטי או שרתים בדרך.",
        },
        {
          icon: HeartHandshake,
          value: "₪0",
          label: "חינם לתמיד",
          detail: "בלי דמי מנוי, בלי תקופת ניסיון ובלי כרטיס אשראי.",
        },
        {
          icon: Layers,
          value: "5",
          label: "Windows · iOS · macOS · Android · Linux",
          detail: "הגנה אחידה לכל מחשב וטלפון בבית, תחת חשבון משפחתי אחד.",
        },
      ]
    : [
        {
          icon: Cpu,
          value: "< 1ms",
          label: "Zero slowdown",
          detail: "Filtering runs right on your device — no slow proxy servers in the middle.",
        },
        {
          icon: HeartHandshake,
          value: "$0",
          label: "Free forever",
          detail: "No monthly subscriptions, no trials, and no credit card required.",
        },
        {
          icon: Layers,
          value: "5",
          label: "Windows · iOS · macOS · Android · Linux",
          detail: "Consistent protection for every computer and phone at home, under one family account.",
        },
      ];

  return (
    <section
      id="editorial"
      style={{ borderTop: "1px solid var(--border)" }}
      className="py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        {/* Section Eyebrow & Editorial Intro */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          className="mb-12 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end"
        >
          <div className="max-w-[640px]">
            <span
              style={{ color: "var(--brand)" }}
              className="font-mono text-[12px] font-medium tracking-widest uppercase"
            >
              {isHe ? "פשוט, מהיר, שקט" : "QUIET BY DESIGN"}
            </span>
            <h2
              style={{
                fontSize: "clamp(28px, 3.6vw, 44px)",
                lineHeight: 1.08,
                letterSpacing: "-0.03em",
                color: "var(--fg)",
              }}
              className="mt-2 font-semibold"
            >
              {isHe
                ? "הגנה שקטה. אינטרנט שתמיד עובד."
                : "Quiet protection. Rock-solid internet."}
            </h2>
          </div>

          <p
            style={{ color: "var(--fg-muted)" }}
            className="max-w-[420px] text-[15.5px] leading-relaxed"
          >
            {isHe
              ? "עובד בשקט ברקע, שומר על חיבור מהיר ויציב, ותמיד משאיר את השליטה בידיים שלכם."
              : "Runs silently in the background, keeps your connection fast and reliable, and always keeps you in control."}
          </p>
        </motion.div>

        {/* Asymmetric Editorial Visual Bento Grid */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Primary Editorial Card — Family Calm */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
            className="astra-surface group relative overflow-hidden lg:col-span-7"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[16/11] lg:h-full lg:min-h-[440px]">
              <Image
                src="/images/family-calm.jpg"
                alt={
                  isHe
                    ? "שולחן עבודה משפחתי מואר ושקט עם מחשב נייד וטלפון מוגנים"
                    : "Sunlit Scandinavian-Mediterranean oak desk with protected laptop and phone"
                }
                fill
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />

              {/* Crisp Editorial Scrim & Inner Ring */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" />
              <div
                style={{ borderRadius: "var(--radius-card)" }}
                className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/15"
              />

              {/* Top Tag */}
              <div className="absolute inset-x-5 top-5 flex items-center justify-between sm:inset-x-7 sm:top-6">
                <span className="astra-glass-media inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-[11px] font-medium tracking-wider text-white/90 uppercase">
                  <span
                    style={{ backgroundColor: "var(--brand-plus)" }}
                    className="h-1.5 w-1.5 rounded-full"
                  />
                  {isHe ? "שקט בבית" : "EVERYDAY CALM"}
                </span>
              </div>

              {/* Bottom Editorial Typography */}
              <div className="absolute inset-x-5 bottom-5 sm:inset-x-7 sm:bottom-7">
                <h3
                  style={{
                    fontSize: "clamp(22px, 2.3vw, 32px)",
                    lineHeight: 1.15,
                    letterSpacing: "-0.025em",
                  }}
                  className="max-w-[22ch] font-semibold text-white"
                >
                  {isHe
                    ? "ראש שקט בבית. בלי להרגיש בכלוב."
                    : "Real peace of mind. Never feels like a cage."}
                </h3>
                <p className="mt-2.5 max-w-[46ch] text-[14px] leading-relaxed text-white/80 sm:text-[15px]">
                  {isHe
                    ? "המחשב והטלפון נשארים מהירים ונעימים לעבודה וללימודים — הסינון עובד בשקט ברקע."
                    : "Laptops and phones stay fast and natural for work and school — filtering runs silently in the background."}
                </p>
              </div>
            </div>
          </motion.article>

          {/* Secondary Optical Engineering Card — DNS Optics */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT }}
            className="astra-surface group relative overflow-hidden lg:col-span-5"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden lg:h-full lg:min-h-[440px]">
              <Image
                src="/images/dns-optics.jpg"
                alt={
                  isHe
                    ? "הדמיה של סינון רשת מהיר ומקומי ישירות על המכשיר"
                    : "Clean glass light prism representing fast local network filtering"
                }
                fill
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />

              {/* Crisp Editorial Scrim & Inner Ring */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />
              <div
                style={{ borderRadius: "var(--radius-card)" }}
                className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/15"
              />

              {/* Top Tag */}
              <div className="absolute inset-x-5 top-5 flex items-center justify-between sm:inset-x-6 sm:top-6">
                <span className="astra-glass-media inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-[11px] font-medium tracking-wider text-white/90 uppercase">
                  <span
                    style={{ backgroundColor: "var(--brand)" }}
                    className="h-1.5 w-1.5 rounded-full"
                  />
                  {isHe ? "סינון מקומי על המכשיר" : "ON-DEVICE FILTERING"}
                </span>
              </div>

              {/* Bottom Editorial Typography */}
              <div className="absolute inset-x-5 bottom-5 sm:inset-x-6 sm:bottom-7">
                <h3
                  style={{
                    fontSize: "clamp(20px, 2vw, 27px)",
                    lineHeight: 1.18,
                    letterSpacing: "-0.02em",
                  }}
                  className="font-semibold text-white"
                >
                  {isHe
                    ? "סינון מקומי בפחות ממילישנייה — ובלי ניתוקים."
                    : "Sub-millisecond local filtering — without breaking Wi-Fi."}
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-white/80">
                  {isHe ? (
                    <>
                      שומר<span style={{ color: "var(--brand-plus)" }}>+</span> בודק שהחיבור תקין לפני הנעילה, עובר אוטומטית לגיבוי במקרה תקלה, וכולל כפתור חירום שמחזיר הכל בלחיצה.
                    </>
                  ) : (
                    "Verifies a live connection before locking, fails over automatically if an upstream drops, and resets your network in one click."
                  )}
                </p>
              </div>
            </div>
          </motion.article>
        </div>

        {/* Bottom 3-Column Architectural Metric Bar */}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {metrics.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: 0.5,
                  delay: 0.06 * idx,
                  ease: EASE_OUT,
                }}
                className="astra-surface flex flex-col justify-between p-6 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    dir="ltr"
                    style={{
                      color: "var(--fg)",
                      letterSpacing: "-0.03em",
                    }}
                    className="font-display text-[30px] leading-none font-semibold tabular-nums sm:text-[34px]"
                  >
                    {item.value}
                  </span>
                  <span
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                      borderColor: "color-mix(in srgb, var(--brand) 20%, transparent)",
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>

                <div
                  style={{ borderTop: "1px solid var(--border)" }}
                  className="mt-4 pt-4"
                >
                  <div
                    style={{ color: "var(--fg)" }}
                    className="text-[14.5px] font-semibold tracking-[-0.01em]"
                  >
                    {item.label}
                  </div>
                  <p
                    style={{ color: "var(--fg-muted)" }}
                    className="mt-1.5 text-[13.5px] leading-relaxed"
                  >
                    {item.detail}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
