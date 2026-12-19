"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Download } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import {
  BusinessPhoneScene,
  CleanSearchScene,
  FamilySyncScene,
} from "./scenario-visuals";

interface ScenarioItem {
  id: "business" | "family" | "focus";
  step: string;
  titleHe: string;
  titleEn: string;
  subtitleHe: string;
  subtitleEn: string;
  bulletsHe: string[];
  bulletsEn: string[];
}

const SCENARIOS: ScenarioItem[] = [
  {
    id: "business",
    step: "01",
    titleHe: "טלפון עסקי ונקי — רק מה שצריך לעבודה",
    titleEn: "Clean work phone — only what matters",
    subtitleHe:
      "WhatsApp לעבודה ולמשפחה (בלי ערוצים), Waze, בנקים וביט — בלי YouTube, בלי TikTok ובלי הסחות דעת.",
    subtitleEn:
      "Keep WhatsApp (without Channels), Waze, and banking — without YouTube, TikTok, or endless feeds.",
    bulletsHe: [
      "עובד בצורה חלקה גם ב-iPhone וגם ב-Android",
      "חוסם התקנת אפליקציות חדשות בלי אישור",
      "מתאים לבעלי עסקים, להורים ולבני נוער",
    ],
    bulletsEn: [
      "Works seamlessly on both iPhone and Android",
      "Prevents unauthorized app installs",
      "Built for business owners, parents, and teens",
    ],
  },
  {
    id: "family",
    step: "02",
    titleHe: "חשבון משפחתי אחד לכל המכשירים בבית",
    titleEn: "One family account for every device",
    subtitleHe:
      "מתקינים בכל טלפון ומחשב, מחברים לחשבון אחד ומעדכנים הגדרות מכל מקום — כשהיסטוריית הגלישה נשארת רק על המכשיר.",
    subtitleEn:
      "Install on every phone and laptop, link one account, and adjust rules anywhere — while browsing history never leaves the device.",
    bulletsHe: [
      "מסנכרן רק כללי הגנה — בלי שום היסטוריית גלישה בענן",
      "שומר הגדרות מקומית וממשיך להגן גם בלי קליטה",
      "שינוי רמת הגנה מרחוק בלחיצה — בחינם לתמיד",
    ],
    bulletsEn: [
      "Syncs policy rules only — zero cloud browsing logs",
      "Cached locally so protection stays active offline",
      "Update protection levels remotely — free forever",
    ],
  },
  {
    id: "focus",
    step: "03",
    titleHe: "חיפוש נקי ושקט נפשי בכל רגע",
    titleEn: "Clean search and calm focus",
    subtitleHe:
      "חיפוש Google נקי בלי תמונות מיותרות ובלי פופאפים. הסינון רץ ישירות על המכשיר, בלי להאט את החיבור.",
    subtitleEn:
      "Clean Google Search without unwanted images or popups. Filtering runs locally on your device with zero slowdown.",
    bulletsHe: [
      "כופה חיפוש בטוח וחוסם תמונות לא רצויות",
      "ללא שרת פרוקסי שמאט את הגלישה",
      "עובד בשקט ברקע על כל המערכת",
    ],
    bulletsEn: [
      "Enforces SafeSearch and filters unwanted image feeds",
      "No remote proxy slowing down your connection",
      "Runs quietly in the background system-wide",
    ],
  },
];

export function ScenariosShowcase() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SCENARIOS.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = SCENARIOS[activeIndex];

  return (
    <section
      id="scenarios"
      style={{ borderTop: "1px solid var(--border)" }}
      className="scroll-mt-20 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="mb-12 max-w-[680px]">
          <h2
            style={{
              fontSize: "clamp(30px, 3.8vw, 46px)",
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: "var(--fg)",
            }}
            className="mt-2 font-semibold"
          >
            {isHe
              ? "הגנה שמתאימה לחיים האמיתיים."
              : "Protection built for real life."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 text-[16.5px] leading-[1.6]"
          >
            {isHe ? (
              <>
                בלי הגדרות מסובכות ובלי כאב ראש. מתקינים את שומר
                <span style={{ color: "var(--brand-plus)" }}>+</span>, מחברים לחשבון המשפחתי ובוחרים את הרמה שמתאימה לכם.
              </>
            ) : (
              <>
                No technical hurdles. Install Shomer
                <span style={{ color: "var(--brand-plus)" }}>+</span>, connect your family account, and choose the mode that fits your day.
              </>
            )}
          </p>
        </div>

        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="grid items-stretch gap-6 lg:grid-cols-[1.25fr_1fr]"
        >
          {/* Animated Live Visual Stage */}
          <div className="astra-surface relative min-h-[350px] w-full overflow-hidden sm:min-h-[400px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="h-full w-full"
              >
                {current.id === "business" && <BusinessPhoneScene isHe={isHe} />}
                {current.id === "family" && <FamilySyncScene isHe={isHe} />}
                {current.id === "focus" && <CleanSearchScene isHe={isHe} />}
              </motion.div>
            </AnimatePresence>

            {/* Progress Bar — comfortable py-3 hit area wrapping thin visual track */}
            <div className="absolute inset-x-4 bottom-1.5 z-20 flex gap-2">
              {SCENARIOS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={isHe ? item.titleHe : item.titleEn}
                  aria-pressed={idx === activeIndex}
                  className="group flex flex-1 cursor-pointer items-center py-3 focus-visible:outline-none"
                >
                  <span
                    style={{ backgroundColor: "var(--border-strong)" }}
                    className="h-1 w-full overflow-hidden rounded-full transition-colors group-hover:bg-[var(--fg-dim)] group-focus-visible:ring-2 group-focus-visible:ring-[var(--brand)]"
                  >
                    {idx === activeIndex && (
                      <motion.div
                        key={`${current.id}-bar`}
                        initial={{ width: "0%" }}
                        animate={{ width: "100%" }}
                        transition={{ duration: 6.5, ease: "linear" }}
                        style={{ backgroundColor: "var(--brand)" }}
                        className="h-full rounded-full"
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Scenario Selector */}
          <div className="flex flex-col justify-between gap-5">
            <div className="space-y-3">
              {SCENARIOS.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-expanded={active}
                    style={{
                      backgroundColor: active ? "var(--bg-elev)" : "transparent",
                      borderColor: active ? "var(--border-strong)" : "var(--border)",
                      borderRadius: "var(--radius-control)",
                    }}
                    className="w-full cursor-pointer border p-4.5 text-start transition-colors hover:bg-[var(--bg-card)] sm:p-5"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        dir="ltr"
                        style={{
                          backgroundColor: active ? "var(--brand-soft)" : "var(--bg-subtle)",
                          color: active ? "var(--brand)" : "var(--fg-dim)",
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold transition-colors"
                      >
                        {item.step}
                      </span>
                      <span
                        style={{ color: active ? "var(--fg)" : "var(--fg-muted)" }}
                        className="text-[15px] font-semibold tracking-[-0.01em] transition-colors"
                      >
                        {isHe ? item.titleHe : item.titleEn}
                      </span>
                    </div>

                    {active && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <p
                          style={{ color: "var(--fg-muted)" }}
                          className="mt-3 text-[13.5px] leading-relaxed"
                        >
                          {isHe ? item.subtitleHe : item.subtitleEn}
                        </p>
                        <ul className="mt-3.5 space-y-2">
                          {(isHe ? item.bulletsHe : item.bulletsEn).map((b) => (
                            <li
                              key={b}
                              style={{ color: "var(--fg-dim)" }}
                              className="flex items-center gap-2 text-[12.5px]"
                            >
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: "var(--brand)" }}
                              />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end">
              <a
                href="#platforms"
                className="t3-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[14px]"
              >
                <Download className="h-4 w-4" />
                <span>
                  {isHe ? "הורדה חינם לכל המכשירים" : "Free Download for All Devices"}
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
