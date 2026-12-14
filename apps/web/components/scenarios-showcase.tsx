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
    titleHe: "טלפון עסקי וכשר — רק מה שצריך באמת",
    titleEn: "Clean business phone — only what you actually need",
    subtitleHe:
      "WhatsApp לשיחות ועבודה (בלי ערוצים), Waze, בנקים וביט — בלי YouTube, בלי TikTok ובלי אפליקציות מסיחות דעת.",
    subtitleEn:
      "WhatsApp for work (without Channels), Waze, and banking — without YouTube, TikTok, or distracting feeds.",
    bulletsHe: [
      "עובד על iPhone ו-Android באותה פשטות",
      "חוסם התקנת אפליקציות חדשות ללא אישור",
      "מושלם לבעלי עסקים, הורים וילדים",
    ],
    bulletsEn: [
      "Works seamlessly on both iPhone and Android",
      "Prevents unauthorized app installs",
      "Built for business owners, parents, and kids",
    ],
  },
  {
    id: "family",
    titleHe: "חשבון משפחתי אחד לכל המכשירים בבית",
    titleEn: "One family account for every device at home",
    subtitleHe:
      "אותה האפליקציה מותקנת אצל כולם. מחברים את הטלפונים והמחשבים לחשבון אחד, ושולטים ברמת ההגנה בלחיצה — בלי שהיסטוריית הגלישה תעלה לענן.",
    subtitleEn:
      "Everyone installs the exact same app. Link phones and computers to one family account and adjust levels anytime — while browsing history never leaves the device.",
    bulletsHe: [
      "סנכרון חכם של ההגדרות בלבד — 0% מעקב",
      "מטמון מקומי על המכשיר שממשיך להגן גם בלי אינטרנט",
      "עדכון רמת הגנה מרחוק כמו רימון — אבל בחינם",
    ],
    bulletsEn: [
      "Syncs only policy rules — zero browsing logs in the cloud",
      "Local on-device cache with automatic retries works even offline",
      "Change protection levels anytime — completely free",
    ],
  },
  {
    id: "focus",
    titleHe: "חיפוש נקי ושקט נפשי בכל רגע",
    titleEn: "Clean search and calm focus every day",
    subtitleHe:
      "גוגל מינימלי ונקי בלי תמונות לא רצויות ובלי פופאפים. הסינון קורה ישירות על המכשיר בשבריר שנייה, בלי להאט את האינטרנט.",
    subtitleEn:
      "Minimal, clean Google search without unwanted images or popups. Filtering happens directly on your device in milliseconds without slowing down your connection.",
    bulletsHe: [
      "אכיפת חיפוש בטוח וחסימת תמונות לא רצויות",
      "ללא שרת פרוקסי שמאט את הגלישה",
      "פועל בשקט ברקע על כל המכשיר",
    ],
    bulletsEn: [
      "Enforces clean search and blocks unwanted image feeds",
      "No slow remote proxy bottlenecking your connection",
      "Runs silently in the background across the whole device",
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
              : "Protection built for real-life moments."}
          </h2>
          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-4 text-[17px] leading-[1.55]"
          >
            {isHe
              ? "לא צריך להבין בהגדרות מסובכות. מורידים את שומר, מחברים לחשבון המשפחתי ובוחרים את הסגנון שמתאים לכם."
              : "No technical setup required. Download Shomer, connect your family account, and pick the mode that fits your day."}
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
