"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Download,
  Heart,
  LayoutDashboard,
  LifeBuoy,
  QrCode,
  ShieldCheck,
  Store,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import {
  ANDROID_APK_URL,
  WINDOWS_INSTALLER_URL,
  WINDOWS_RESET_SCRIPT_URL,
} from "@/lib/downloads";
import { AndroidIcon, AppleIcon, WindowsIcon } from "@/components/brand-icons";

export interface GuideFaqItem {
  id: string;
  categoryHe: string;
  categoryEn: string;
  questionHe: string;
  questionEn: string;
  answerHe: string;
  answerEn: string;
}

interface GuideClientProps {
  faqItems: readonly GuideFaqItem[];
}

interface PlatformGuideCard {
  id: string;
  titleHe: string;
  titleEn: string;
  subtitleHe: string;
  subtitleEn: string;
  durationHe: string;
  durationEn: string;
  stepsHe: readonly string[];
  stepsEn: readonly string[];
  primaryCta: {
    href: string;
    labelHe: string;
    labelEn: string;
    external?: boolean;
  };
  secondaryCta?: {
    href: string;
    labelHe: string;
    labelEn: string;
    download?: boolean;
    mono?: boolean;
  };
  icon: "android" | "apple" | "windows" | "b2b";
}

const PLATFORM_GUIDES: readonly PlatformGuideCard[] = [
  {
    id: "android",
    icon: "android",
    titleHe: "אנדרואיד — Device Owner ו-Private DNS",
    titleEn: "Android — Device Owner & Private DNS",
    subtitleHe: "הגנה קשיחה נגד הסרה + חסימת ערוצי וואטסאפ",
    subtitleEn: "Tamper-resistant lock + WhatsApp Channel Guard",
    durationHe: "3 דקות",
    durationEn: "3 min",
    stepsHe: [
      "לנעילה מלאה ללא אפשרות הסרה: סרקו את קוד ה-QR של Android Enterprise במכשיר מאופס, או התקינו את shomer-release.apk והגדירו Private DNS במכשיר קיים.",
      "הפעילו את הגנת ערוצי וואטסאפ ופרופיל עסקי כשר — שיחות, קבוצות עבודה, בנקים, ביט וווייז ממשיכים לעבוד כרגיל.",
      "נעלו את שינוי ההגדרות עם קוד הורה (PIN) או שותף אחריות מהחשבון המשפחתי.",
    ],
    stepsEn: [
      "For non-removable protection: scan the Android Enterprise QR on a reset device, or install shomer-release.apk and enable Private DNS on an existing phone.",
      "Turn on WhatsApp Channel Guard and the Kosher Business preset so calls, work groups, banking apps, Bit, and Waze work seamlessly.",
      "Lock settings behind a Parent PIN or Accountability Partner from your Family Dashboard.",
    ],
    primaryCta: {
      href: "/dashboard",
      labelHe: "הגדרת אנדרואיד בדשבורד",
      labelEn: "Configure Android",
    },
    secondaryCta: {
      href: ANDROID_APK_URL,
      labelHe: "הורדת APK",
      labelEn: "Download APK",
      download: true,
    },
  },
  {
    id: "ios",
    icon: "apple",
    titleHe: "אייפון ואייפד — פרופיל ו-Supervised MDM",
    titleEn: "iPhone & iPad — Profile & Supervised MDM",
    subtitleHe: "פרופיל .mobileconfig עם DoH מוצפן לכל משפחה או נעילה ב-MDM",
    subtitleEn: "Per-family encrypted DoH .mobileconfig profile or locked Supervised MDM",
    durationHe: "3 דקות",
    durationEn: "3 min",
    stepsHe: [
      "הפיקו פרופיל .mobileconfig עם DNS מוצפן (DoH) מתוך הדשבורד והתקינו דרך הגדרות ← כללי ← ניהול VPN והתקן.",
      "להגנה קשיחה שלא ניתנת להסרה ע״י המשתמש: חברו את המכשיר ל-Apple Configurator במצב Supervised והצמידו ל-MDM של שומר+.",
      "שלטו מרחוק ברשימות אישור, הגבלות Safari ושעות שקט לשבת וחג — בלי להאט את המכשיר.",
    ],
    stepsEn: [
      "Generate an encrypted DoH .mobileconfig profile from the dashboard and install via Settings -> General -> VPN & Device Management.",
      "For tamper-proof removal lock: supervise the device with Apple Configurator and enroll into Shomer+ MDM.",
      "Manage allowlists, Safari restrictions, and Shabbat Quiet Hours remotely with zero battery or speed penalty.",
    ],
    primaryCta: {
      href: "/dashboard",
      labelHe: "הפקת פרופיל iOS",
      labelEn: "Generate iOS Profile",
    },
  },
  {
    id: "windows",
    icon: "windows",
    titleHe: "Windows — התקנה מקומית + שחזור חירום",
    titleEn: "Windows — Local Installer & Emergency Reset",
    subtitleHe: "סינון DNS מקומי מהיר עם הבטחת Anti-Lockout",
    subtitleEn: "Fast on-device DNS with Anti-Lockout guarantee",
    durationHe: "2 דקות",
    durationEn: "2 min",
    stepsHe: [
      "הפעילו את ShomerSetup.exe — המנוע מאמת שפורט 53 פעיל ומגיב לפני כל שינוי בהגדרות הרשת (Bind-Before-Lock).",
      "התחברו לחשבון המשפחתי ובחרו רמת סינון — פועל בכל דפדפן בלי תעודות ריגול ובלי האטה.",
      "שקט נפשי מלא: כפתור איפוס רשת בחירום זמין בתפריט ההתחלה, במגש המערכת ובסקריפט העצמאי.",
    ],
    stepsEn: [
      "Run ShomerSetup.exe — the local engine binds port 53 and verifies live DNS resolution before applying any lock (Bind-Before-Lock).",
      "Sign in to your household profile and pick a preset — protects every browser with zero proxy slowdown.",
      "Full peace of mind: 1-click Emergency Network Reset is always available in the tray, Start Menu, and standalone script.",
    ],
    primaryCta: {
      href: WINDOWS_INSTALLER_URL,
      labelHe: "הורדת ShomerSetup.exe",
      labelEn: "Download ShomerSetup.exe",
      external: true,
    },
    secondaryCta: {
      href: WINDOWS_RESET_SCRIPT_URL,
      labelHe: "Reset-ShomerNetwork.ps1",
      labelEn: "Reset-ShomerNetwork.ps1",
      download: true,
      mono: true,
    },
  },
  {
    id: "b2b",
    icon: "b2b",
    titleHe: "חנויות סלולר וטכנאים — אשף QR ב-5 דקות",
    titleEn: "Phone Shops & Techs — 5-Minute QR Wizard",
    subtitleHe: "פורטל B2B חינמי להכנת מכשירים כשרים ללקוחות",
    subtitleEn: "Free B2B portal to provision customer devices fast",
    durationHe: "5 דקות",
    durationEn: "5 min",
    stepsHe: [
      "פתחו חשבון חנות או טכנאי קהילתי בפורטל המשווקים — ₪0 דמי רישיון ו-₪0 עמלה למכשיר.",
      "בחרו פרופיל מוכן ללקוח (עסקי כשר, נוער, משפחה או מותאם אישית) והציגו את קוד ה-QR לסריקה מהירה.",
      "מסרו ללקוח מכשיר מוגן ומאומת תוך 5 דקות עם העברת שליטה מסודרת להורה או לשותף אחריות.",
    ],
    stepsEn: [
      "Create a shop or community technician workspace in the Reseller Portal — $0 license fees and $0 per-device royalties.",
      "Pick a ready-made customer preset (Kosher Business, Youth, Family, or Custom) and display the 1-scan QR code.",
      "Hand over a verified, tamper-resistant phone in under 5 minutes with clean parent or partner handoff.",
    ],
    primaryCta: {
      href: "/reseller",
      labelHe: "כניסה לפורטל B2B",
      labelEn: "Open B2B Portal",
    },
  },
];

function PlatformIcon({ kind }: { kind: PlatformGuideCard["icon"] }) {
  if (kind === "android") {
    return <AndroidIcon className="h-5 w-5" />;
  }
  if (kind === "apple") {
    return <AppleIcon className="h-5 w-5" />;
  }
  if (kind === "windows") {
    return <WindowsIcon className="h-5 w-5" />;
  }
  return <QrCode className="h-5 w-5" />;
}

export function GuideClient({ faqItems }: GuideClientProps) {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";
  const Arrow = isHe ? ArrowLeft : ArrowRight;

  const [openIds, setOpenIds] = useState<string[]>(() =>
    faqItems[0] ? [faqItems[0].id] : [],
  );

  const allExpanded = openIds.length === faqItems.length && faqItems.length > 0;

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    if (allExpanded) {
      setOpenIds([]);
    } else {
      setOpenIds(faqItems.map((item) => item.id));
    }
  };

  return (
    <div dir={dir} className="relative overflow-x-clip">
      {/* Editorial Hero */}
      <section
        className="astra-ambient-hero relative border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div
          aria-hidden="true"
          className="t3-grid-bg pointer-events-none absolute inset-0 opacity-75"
        />
        <div className="relative mx-auto max-w-[1120px] px-5 pt-16 pb-14 sm:px-8 sm:pt-24 sm:pb-20">
          <div className="max-w-[740px]">
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                color: "var(--brand)",
              }}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isHe ? "מדריך התקנה ושאלות נפוצות" : "Setup Guide & FAQ"}
              </span>
            </div>

            <h1
              style={{ color: "var(--fg)", letterSpacing: "-0.03em" }}
              className="mt-6 text-[32px] font-semibold leading-[1.12] sm:text-[48px]"
            >
              {isHe ? (
                <>
                  הגנה מלאה ב-3 דקות.
                  <br />
                  <span style={{ color: "var(--fg-muted)" }}>
                    כל התשובות, בלי אותיות קטנות.
                  </span>
                </>
              ) : (
                <>
                  Protected in 3 minutes.
                  <br />
                  <span style={{ color: "var(--fg-muted)" }}>
                    Clear answers, zero fine print.
                  </span>
                </>
              )}
            </h1>

            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-5 max-w-[620px] text-[15.5px] leading-relaxed sm:text-[17px]"
            >
              {isHe
                ? "המדריך המלא להתקנת שומר+ באנדרואיד, אייפון, Windows וחנויות סלולר — כולל תשובות שקופות על חסימת ערוצי וואטסאפ, טלפון עסקי כשר, סינון מקומי והבטחת Anti-Lockout."
                : "Everything you need to set up Shomer+ on Android, iPhone, Windows, and B2B phone shops — plus honest answers on WhatsApp Channel blocking, Kosher Business phones, local filtering, and our Anti-Lockout guarantee."}
            </p>

            {/* Quick-Jump Anchor Pills */}
            <div className="mt-8 flex flex-wrap items-center gap-2.5">
              <a
                href="#quick-start"
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-opacity hover:opacity-90"
              >
                <span>{isHe ? "התקנה ב-3 דקות" : "3-Minute Setup"}</span>
                <Arrow className="h-3.5 w-3.5" />
              </a>
              <a
                href="#faq"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  color: "var(--fg)",
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
              >
                <span>{isHe ? "שאלות נפוצות" : "Common Questions"}</span>
              </a>
              <a
                href="#anti-lockout"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  color: "var(--fg-muted)",
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              >
                <LifeBuoy
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--brand)" }}
                />
                <span>{isHe ? "שחזור חירום" : "Emergency Reset"}</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Quick-Start 3-Minute Setup Cards */}
      <section
        id="quick-start"
        className="mx-auto max-w-[1120px] scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p
              style={{ color: "var(--brand)" }}
              className="font-mono text-[11.5px] font-semibold tracking-wider uppercase"
            >
              {isHe ? "התחלה מהירה לפי פלטפורמה" : "Quick-Start by Platform"}
            </p>
            <h2
              style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
              className="mt-2 text-[26px] font-semibold leading-tight sm:text-[34px]"
            >
              {isHe
                ? "בחרו מכשיר והתחילו תוך 3 דקות"
                : "Pick your device and start in 3 minutes"}
            </h2>
          </div>
          <p
            style={{ color: "var(--fg-dim)" }}
            className="max-w-[360px] text-[13.5px] leading-relaxed"
          >
            {isHe
              ? "כל ההתקנות חינמיות לחלוטין (₪0), בקוד פתוח, ללא כרטיס אשראי וללא חיבור לשרתי ריגול."
              : "Every setup is 100% free ($0), open source, with no credit card and zero cloud surveillance."}
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {PLATFORM_GUIDES.map((card) => {
            const steps = isHe ? card.stepsHe : card.stepsEn;
            return (
              <article
                key={card.id}
                className="astra-surface flex flex-col justify-between p-6 sm:p-7"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          borderColor: "var(--border)",
                          color: "var(--brand)",
                        }}
                      >
                        <PlatformIcon kind={card.icon} />
                      </span>
                      <div>
                        <h3
                          style={{ color: "var(--fg)" }}
                          className="text-[17px] font-semibold leading-snug"
                        >
                          {isHe ? card.titleHe : card.titleEn}
                        </h3>
                        <p
                          style={{ color: "var(--fg-dim)" }}
                          className="mt-0.5 text-[13px]"
                        >
                          {isHe ? card.subtitleHe : card.subtitleEn}
                        </p>
                      </div>
                    </div>

                    <span
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border)",
                        color: "var(--fg-muted)",
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-medium"
                    >
                      <Clock className="h-3 w-3" />
                      <span>{isHe ? card.durationHe : card.durationEn}</span>
                    </span>
                  </div>

                  {/* 3-Step List */}
                  <ol className="mt-6 space-y-3.5">
                    {steps.map((step, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 text-[13.5px] leading-relaxed"
                      >
                        <span
                          style={{
                            backgroundColor: "var(--bg-elev)",
                            borderColor: "var(--border-strong)",
                            color: "var(--fg)",
                          }}
                          className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-semibold"
                        >
                          {idx + 1}
                        </span>
                        <span style={{ color: "var(--fg-muted)" }}>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Card Actions */}
                <div
                  className="mt-7 flex flex-wrap items-center gap-2.5 pt-5"
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  {card.primaryCta.external ? (
                    <a
                      href={card.primaryCta.href}
                      style={{
                        backgroundColor: "var(--inv-bg)",
                        color: "var(--inv-fg)",
                      }}
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-opacity hover:opacity-90"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {isHe
                          ? card.primaryCta.labelHe
                          : card.primaryCta.labelEn}
                      </span>
                    </a>
                  ) : (
                    <Link
                      href={card.primaryCta.href}
                      style={{
                        backgroundColor: "var(--inv-bg)",
                        color: "var(--inv-fg)",
                      }}
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-opacity hover:opacity-90"
                    >
                      <span>
                        {isHe
                          ? card.primaryCta.labelHe
                          : card.primaryCta.labelEn}
                      </span>
                      <Arrow className="h-3.5 w-3.5 shrink-0" />
                    </Link>
                  )}

                  {card.secondaryCta && (
                    <a
                      href={card.secondaryCta.href}
                      download={card.secondaryCta.download}
                      style={{
                        backgroundColor: "var(--bg-elev)",
                        borderColor: "var(--border)",
                        color: "var(--fg-muted)",
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span
                        dir={card.secondaryCta.mono ? "ltr" : undefined}
                        className={
                          card.secondaryCta.mono
                            ? "font-mono text-[12px]"
                            : undefined
                        }
                      >
                        {isHe
                          ? card.secondaryCta.labelHe
                          : card.secondaryCta.labelEn}
                      </span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 2: High-Intent Bilingual Expandable FAQ Accordion */}
      <section
        id="faq"
        className="scroll-mt-20 border-y"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--bg-elev)",
        }}
      >
        <div className="mx-auto max-w-[1120px] px-5 py-16 sm:px-8 sm:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.45fr] lg:gap-14">
            {/* Editorial Sticky Left/Start Column */}
            <div className="lg:sticky lg:top-24 lg:self-start">
              <p
                style={{ color: "var(--brand)" }}
                className="font-mono text-[11.5px] font-semibold tracking-wider uppercase"
              >
                {isHe ? "שאלות נפוצות" : "Frequently Asked Questions"}
              </p>
              <h2
                style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
                className="mt-2 text-[26px] font-semibold leading-tight sm:text-[34px]"
              >
                {isHe
                  ? "תשובות ישרות לשאלות שכולם שואלים"
                  : "Direct answers to the questions people actually search"}
              </h2>
              <p
                style={{ color: "var(--fg-muted)" }}
                className="mt-4 text-[14.5px] leading-relaxed"
              >
                {isHe
                  ? "בלי הבטחות שיווקיות מנופחות — כך שומר+ עובד באמת מול רימון, נטפרי והדרן, מה קורה בוואטסאפ ובתמונות, ואיך מבטיחים שלא תיתקעו אף פעם בלי אינטרנט."
                  : "No inflated marketing claims — here is exactly how Shomer+ compares to paid filters, how WhatsApp and image filtering work locally, and how we guarantee you never get locked out."}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={toggleAll}
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                  }}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-[12.5px] font-medium transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                >
                  <span>
                    {allExpanded
                      ? isHe
                        ? "כווץ הכל"
                        : "Collapse all"
                      : isHe
                        ? "פתח את כל התשובות"
                        : "Expand all answers"}
                  </span>
                </button>
              </div>
            </div>

            {/* Clean Hairline-Divided FAQ Accordion */}
            <div
              className="astra-surface divide-y overflow-hidden"
              style={{ borderColor: "var(--border)" }}
            >
              {faqItems.map((item) => {
                const isOpen = openIds.includes(item.id);
                const question = isHe ? item.questionHe : item.questionEn;
                const answer = isHe ? item.answerHe : item.answerEn;
                const category = isHe ? item.categoryHe : item.categoryEn;
                const panelId = `faq-panel-${item.id}`;
                const buttonId = `faq-btn-${item.id}`;

                return (
                  <div
                    key={item.id}
                    style={{ borderColor: "var(--border)" }}
                  >
                    <h3 className="m-0">
                      <button
                        id={buttonId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleItem(item.id)}
                        className="flex w-full cursor-pointer items-start justify-between gap-4 px-5 py-5 text-start transition-colors hover:bg-[var(--bg-subtle)] sm:px-7 sm:py-6"
                      >
                        <div className="min-w-0 flex-1">
                          <span
                            style={{ color: "var(--brand)" }}
                            className="font-mono text-[11px] font-semibold tracking-wider uppercase"
                          >
                            {category}
                          </span>
                          <span
                            style={{ color: "var(--fg)" }}
                            className="mt-1 block text-[16px] font-semibold leading-snug sm:text-[17px]"
                          >
                            {question}
                          </span>
                        </div>
                        <span
                          style={{
                            backgroundColor: isOpen
                              ? "var(--brand-soft)"
                              : "var(--bg-subtle)",
                            color: isOpen ? "var(--brand)" : "var(--fg-muted)",
                          }}
                          className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors"
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </span>
                      </button>
                    </h3>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 pb-6 sm:px-7 sm:pb-7">
                            <p
                              style={{ color: "var(--fg-muted)" }}
                              className="text-[14.5px] leading-[1.75]"
                            >
                              {answer}
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Anti-Lockout Guarantee Strip */}
      <section
        id="anti-lockout"
        className="mx-auto max-w-[1120px] scroll-mt-20 px-5 pt-16 sm:px-8 sm:pt-20"
      >
        <div className="astra-surface flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="max-w-[660px]">
            <div
              className="inline-flex items-center gap-2 text-[12.5px] font-semibold"
              style={{ color: "var(--brand)" }}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                {isHe ? "הבטחת Anti-Lockout" : "Anti-Lockout Guarantee"}
              </span>
            </div>
            <h2
              style={{ color: "var(--fg)", letterSpacing: "-0.02em" }}
              className="mt-2 text-[22px] font-semibold leading-snug sm:text-[26px]"
            >
              {isHe
                ? "האינטרנט שלכם לעולם לא נתקע — גם במקרה תקלה"
                : "Your internet is never trapped — even in an emergency"}
            </h2>
            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-2.5 text-[14px] leading-relaxed"
            >
              {isHe
                ? "אתר שומר+ פתוח תמיד גם במצב סינון מחמיר, וב-Windows סקריפט החירום Reset-ShomerNetwork.ps1 משחזר את הגדרות ה-DNS וחומת האש למצב יצרן בלחיצה אחת."
                : "The Shomer+ site remains accessible even under strict filtering, and on Windows our standalone Reset-ShomerNetwork.ps1 script restores DHCP DNS and firewall defaults in one click."}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px]">
              {(isHe
                ? [
                    "Bind-Before-Lock לפני שינוי DNS",
                    "שחזור אוטומטי בכיבוי ובהסרה",
                    "גישה תמידית לאתר שומר+",
                  ]
                : [
                    "Bind-Before-Lock before DNS change",
                    "Guaranteed teardown on exit & uninstall",
                    "Always-reachable Shomer+ site",
                  ]
              ).map((point) => (
                <span
                  key={point}
                  className="inline-flex items-center gap-1.5"
                  style={{ color: "var(--fg-dim)" }}
                >
                  <Check
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--brand)" }}
                  />
                  <span>{point}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <a
              href={WINDOWS_RESET_SCRIPT_URL}
              download
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border-strong)",
                color: "var(--fg)",
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <LifeBuoy
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--brand)" }}
              />
              <span dir="ltr" className="font-mono text-[12.5px]">
                Reset-ShomerNetwork.ps1
              </span>
            </a>
          </div>
        </div>
      </section>

      {/* Section 4: Flagship Bottom CTAs */}
      <section className="mx-auto max-w-[1120px] px-5 py-16 sm:px-8 sm:py-24">
        <div
          className="rounded-[var(--radius-card)] border p-7 sm:p-11"
          style={{
            borderColor: "var(--border)",
            background:
              "radial-gradient(ellipse 70% 60% at 50% 0%, color-mix(in srgb, var(--brand) 10%, transparent) 0%, var(--bg-card) 72%)",
          }}
        >
          <div className="mx-auto max-w-[660px] text-center">
            <h2
              style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
              className="text-[26px] font-semibold leading-tight sm:text-[36px]"
            >
              {isHe ? (
                <>
                  מוכנים להתחיל עם שומר
                  <span style={{ color: "var(--brand-plus)" }}>+</span>?
                </>
              ) : (
                <>
                  Ready to get started with Shomer
                  <span style={{ color: "var(--brand-plus)" }}>+</span>?
                </>
              )}
            </h2>
            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-3.5 text-[15px] leading-relaxed"
            >
              {isHe
                ? "פתחו חשבון משפחתי חינם, הצטרפו כחנות סלולר או טכנאי בפורטל B2B, או תמכו בפרויקט הקוד הפתוח."
                : "Open a free family dashboard, provision customer devices via the B2B portal, or support the open-source mission."}
            </p>

            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/dashboard"
                className="t3-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 px-6 py-2.5 text-[14px]"
              >
                <LayoutDashboard className="h-4 w-4 shrink-0" />
                <span>
                  {isHe
                    ? "פתח חשבון משפחתי חינם"
                    : "Open Free Family Dashboard"}
                </span>
                <Arrow className="h-4 w-4 shrink-0" />
              </Link>

              <Link
                href="/reseller"
                className="t3-btn-ghost inline-flex min-h-[46px] items-center justify-center gap-2 px-5 py-2.5 text-[14px]"
              >
                <Store className="h-4 w-4 shrink-0" />
                <span>
                  {isHe ? "פורטל חנויות וטכנאים (B2B)" : "Reseller Portal (B2B)"}
                </span>
              </Link>

              <Link
                href="/support"
                className="t3-btn-ghost inline-flex min-h-[46px] items-center justify-center gap-2 px-5 py-2.5 text-[14px]"
              >
                <Heart className="h-4 w-4 shrink-0" />
                <span>{isHe ? "תמיכה בפרויקט" : "Support the Project"}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
