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
    titleHe: "טלפון עסקי ונקי — רק מה שצריך לעבודה",
    titleEn: "Clean work phone — only what you need",
    subtitleHe:
      "WhatsApp לשיחות ועבודה (בלי ערוצים), Waze, בנקים וביט — בלי YouTube, בלי TikTok ובלי הסחות דעת.",
    subtitleEn:
      "Keep WhatsApp for work (without Channels), Waze, and banking — without YouTube, TikTok, or endless feeds.",
    bulletsHe: [
      "עובד בפשטות גם ב-iPhone וגם ב-Android",
      "מונע התקנת אפליקציות חדשות בלי אישור",
      "מתאים לבעלי עסקים, להורים ולילדים",
    ],
    bulletsEn: [
      "Works cleanly on both iPhone and Android",
      "Blocks unauthorized app installs",
      "Great for business owners, parents, and kids",
    ],
  },
  {
    id: "family",
    titleHe: "חשבון משפחתי אחד לכל המכשירים בבית",
    titleEn: "One family account for every device",
    subtitleHe:
      "מתקינים אצל כולם, מחברים לחשבון אחד ומעדכנים רמת הגנה מכל מקום — בזמן שהיסטוריית הגלישה נשארת רק על המכשיר.",
    subtitleEn:
      "Install on every phone and laptop, connect to one account, and adjust rules anytime — while browsing history never leaves the device.",
    bulletsHe: [
      "מסנכרן רק הגדרות — היסטוריית הגלישה נשארת רק אצלכם",
      "שומר הגדרות מקומית וממשיך להגן גם בלי קליטה",
      "שינוי רמת הגנה מרחוק בלחיצה — לגמרי בחינם",
    ],
    bulletsEn: [
      "Syncs policy rules only — zero cloud browsing logs",
      "Cached locally so protection stays active even offline",
      "Adjust protection levels from anywhere — completely free",
    ],
  },
  {
    id: "focus",
    titleHe: "חיפוש נקי ושקט נפשי בכל רגע",
    titleEn: "Clean search and calm focus",
    subtitleHe:
      "חיפוש גוגל נקי בלי תמונות לא רצויות ובלי פופאפים. הסינון קורה ישירות על המכשיר, בלי להאט את האינטרנט.",
    subtitleEn:
      "Clean Google search without unwanted images or popups. Filtering runs locally on your device without slowing you down.",
    bulletsHe: [
      "חיפוש בטוח כפוי וחסימת תמונות לא רצויות",
      "בלי שרת פרוקסי שמאט את האינטרנט",
      "עובד בשקט ברקע על כל המכשיר",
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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SCENARIOS.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const current = SCENARIOS[activeIndex];

  return (
    <section
      id="scenarios"
      style={{ borderTop: "1px solid var(--border)" }}
      className="scroll-mt-20 py-20"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="mb-10 max-w-[680px]">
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
              ? "הגנה שמתאימה לחיים האמיתיים."
              : "Protection built for real life."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 text-[17px] leading-[1.55]"
          >
            {isHe
              ? "בלי הגדרות מסובכות. מורידים את שומר, מחברים לחשבון המשפחתי ובוחרים את הרמה שמתאימה לכם."
              : "No technical hurdles. Install Shomer, sign in to your family account, and pick the mode that fits your day."}
          </p>
        </div>

        <div className="grid items-stretch gap-6 lg:grid-cols-[1.25fr_1fr]">
          {/* Animated Live Visual Stage */}
          <div
            style={{
              backgroundColor: "var(--bg-card)",
              boxShadow: "0 0 0 1px var(--border-strong)",
            }}
            className="relative min-h-[340px] w-full overflow-hidden rounded-[12px] sm:min-h-[380px]"
          >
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

            {/* Progress Bar */}
            <div className="absolute inset-x-4 bottom-4 z-20 flex gap-2">
              {SCENARIOS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={isHe ? item.titleHe : item.titleEn}
                  style={{ backgroundColor: "var(--border-strong)" }}
                  className="h-1 flex-1 overflow-hidden rounded-full cursor-pointer"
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
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Scenario Selector */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              {SCENARIOS.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    style={{
                      backgroundColor: active ? "var(--bg-card)" : "transparent",
                      borderColor: active ? "var(--border-strong)" : "var(--border)",
                    }}
                    className="w-full rounded-[12px] border p-4 text-start transition-colors hover:bg-[var(--bg-card)] cursor-pointer"
                  >
                    <div
                      style={{ color: active ? "var(--fg)" : "var(--fg-muted)" }}
                      className="text-[15px] font-semibold"
                    >
                      {isHe ? item.titleHe : item.titleEn}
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
                          className="mt-2 text-[13.5px] leading-relaxed"
                        >
                          {isHe ? item.subtitleHe : item.subtitleEn}
                        </p>
                        <ul className="mt-3 space-y-1.5">
                          {(isHe ? item.bulletsHe : item.bulletsEn).map((b) => (
                            <li
                              key={b}
                              style={{ color: "var(--fg-dim)" }}
                              className="flex items-center gap-2 text-[12.5px]"
                            >
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: "var(--ok)" }}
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
