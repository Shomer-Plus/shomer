"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { Cpu, HeartHandshake, Layers } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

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
        {/* Editorial Intro — zero eyebrow kicker (Impeccable craft-floor) */}
        <div className="mb-12 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-[640px]">
            <h2
              style={{
                fontSize: "clamp(28px, 3.6vw, 44px)",
                lineHeight: 1.08,
                letterSpacing: "-0.03em",
                color: "var(--fg)",
              }}
              className="font-semibold"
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
        </div>

        {/* Asymmetric Editorial Visual Bento Grid */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Primary Editorial Card — Family Calm */}
          <motion.article
            initial={false}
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
            initial={false}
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

        {/* Unified Swiss-Style Architectural Trust Rail (zero repetitive metric card boxes) */}
        <div
          style={{
            borderTop: "1px solid var(--border)",
            borderBottom: "1px solid var(--border)",
          }}
          className="mt-10 grid divide-y divide-[var(--border)] md:grid-cols-3 md:divide-x md:divide-y-0 rtl:md:divide-x-reverse"
        >
          {metrics.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex flex-col justify-between gap-3 py-6 md:px-7 md:first:ps-0 md:last:pe-0"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span
                    dir="ltr"
                    style={{
                      color: "var(--fg)",
                      letterSpacing: "-0.03em",
                    }}
                    className="font-display text-[28px] leading-none font-semibold tabular-nums sm:text-[32px]"
                  >
                    {item.value}
                  </span>
                  <Icon
                    aria-hidden="true"
                    style={{ color: "var(--brand)" }}
                    className="h-4 w-4 shrink-0"
                  />
                </div>
                <div>
                  <div
                    style={{ color: "var(--fg)" }}
                    className="text-[14.5px] font-semibold tracking-[-0.01em]"
                  >
                    {item.label}
                  </div>
                  <p
                    style={{ color: "var(--fg-muted)" }}
                    className="mt-1 text-[13.5px] leading-relaxed"
                  >
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
