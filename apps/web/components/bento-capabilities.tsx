"use client";

import React from "react";
import { Lock, Check, ShieldAlert, Smartphone, MessageSquareOff, Search, Store } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { SpotlightCard } from "./spotlight-card";

export function BentoCapabilities() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  const appRules = [
    {
      icon: MessageSquareOff,
      app: "WhatsApp",
      rule: isHe ? "הודעות וקבוצות בלבד • ערוצים חסומים" : "Chats & groups only • Channels blocked",
      badge: isHe ? "מסונן" : "Filtered",
      accent: false,
    },
    {
      icon: Search,
      app: "Google Search",
      rule: isHe ? "חיפוש נקי וכשר בלבד (SafeSearch נעול)" : "Clean results only (Strict SafeSearch)",
      badge: isHe ? "נעול" : "Enforced",
      accent: false,
    },
    {
      icon: Store,
      app: isHe ? "Play Store / App Store" : "Play Store / App Store",
      rule: isHe ? "התקנת אפליקציות רק באישור מנהל" : "New installs require Guardian approval",
      badge: isHe ? "באישור בלבד" : "Admin Only",
      accent: true,
    },
    {
      icon: Smartphone,
      app: isHe ? "הגנה מערכתית (MDM / Daemon)" : "System-Wide (MDM / Daemon)",
      rule: isHe ? "פועל על כל האפליקציות, לא רק בדפדפן" : "Covers every app, not just the browser",
      badge: "SYSTEM",
      accent: false,
    },
  ];

  const defenseRows = [
    {
      name: isHe ? "חסימת עקיפת DoH בדפדפנים" : "Browser DoH Policy Lock",
      target: "Chrome • Edge • Firefox",
    },
    {
      name: isHe ? "חוקי פיירוול מערכתיים (Port 53 / 853)" : "OS Firewall Enforcement (53 / 853)",
      target: "WFP • pf • nftables",
    },
    {
      name: isHe ? "רשימות קהילתיות מתעדכנות אוטומטית" : "Automated Community Blocklists",
      target: "OISD NSFW • HaGeZi • UT1",
    },
  ];

  return (
    <section id="how-it-works" className="relative py-20 sm:py-28">
      <div className="section-hairline absolute top-0 inset-x-0 h-px" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-chrome text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            {isHe
              ? "שליטה מלאה על כל המכשיר. בלי מנוי חודשי."
              : "Total device control. Zero monthly fees."}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            {isHe
              ? "לא עוד חוסם אתרים בסיסי בדפדפן — שומר נבנה להגן על כל הטלפון והמחשב: אפליקציות, חיפוש, חנות אפליקציות ונעילה נגד הסרה."
              : "Not just a browser ad-blocker — Shomer is engineered to protect the entire phone and computer: apps, search, app stores, and tamper-resistant locks."}
          </p>
        </div>

        {/* Asymmetric 12-Col Bento Grid */}
        <div className="mt-12 grid gap-4 lg:grid-cols-12">
          {/* Wide Card 1: Whole-Device & App-Level Control */}
          <SpotlightCard className="p-6 sm:p-7 lg:col-span-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {isHe ? "סינון עמוק ברמת האפליקציות והמכשיר" : "Deep App & Phone Protection"}
                </h3>
                <p className="mt-1 text-sm text-zinc-400">
                  {isHe
                    ? "הגנה על WhatsApp, Google וחנויות אפליקציות דרך Android Device Owner, iOS Supervised ומנוע Rust במחשב."
                    : "Control WhatsApp, Google, and app stores via Android Device Owner, iOS Supervised profiles, and the Rust desktop daemon."}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {appRules.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.app}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/60 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-zinc-400" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">
                          {item.app}
                        </div>
                        <div className="truncate text-[11px] text-zinc-500">
                          {item.rule}
                        </div>
                      </div>
                    </div>
                    <span
                      className={
                        item.accent
                          ? "shrink-0 rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-orange-300"
                          : "shrink-0 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300"
                      }
                    >
                      {item.badge}
                    </span>
                  </div>
                );
              })}
            </div>
          </SpotlightCard>

          {/* Card 2: Guardian Lock & Approval Flow */}
          <SpotlightCard
            id="lock-mode"
            glowColor="rgba(249, 115, 22, 0.14)"
            className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-5"
          >
            <div>
              <h3 className="text-lg font-bold text-white">
                {isHe ? "נעילת שותף והשהיית זמן" : "Guardian Lock & Time-Delay"}
              </h3>
              <p className="mt-1 text-sm text-zinc-400">
                {isHe
                  ? "כדי לשנות רמת סינון או להסיר — נדרש קוד של שותף/הורה או המתנה של 24–72 שעות. שקוף, ללא רוגלה."
                  : "Changing rules or uninstalling requires your Guardian PIN or a 24–72h cooldown. Transparent, antivirus-clean."}
              </p>

              {/* Embedded Approval Request UI */}
              <div className="mt-6 rounded-xl border border-white/[0.08] bg-black/75 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-semibold text-white">
                    <Lock className="h-3.5 w-3.5 text-orange-400" />
                    {isHe ? "בקשת שינוי הגדרות" : "Policy Change Request"}
                  </span>
                  <span dir="ltr" className="font-mono text-[10px] text-orange-300">
                    LOCKED
                  </span>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                  {isHe
                    ? "הסרת שומר או פתיחת קטגוריה חסומה נעולה. הזן קוד שותף אחריות או התחל ספירה לאחור."
                    : "Uninstall and category overrides are locked. Enter Guardian PIN or initiate cooldown."}
                </p>
                <div className="mt-3 flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 font-mono text-[11px]">
                  <span dir="ltr" className="text-zinc-300">
                    PIN: • • • • • •
                  </span>
                  <span className="flex items-center gap-1 text-emerald-400">
                    <ShieldAlert className="h-3 w-3" />
                    <span dir="ltr">48h delay</span>
                  </span>
                </div>
              </div>
            </div>

            <div
              dir="ltr"
              className="mt-4 rounded-xl border border-white/[0.07] bg-black/70 px-3.5 py-2.5 font-mono text-[11px] text-zinc-300"
            >
              <span className="text-emerald-400">$ </span>
              shomer lock-pin --pin 482910
            </div>
          </SpotlightCard>

          {/* Card 3: Pure Performance & Privacy */}
          <SpotlightCard className="p-6 sm:p-7 lg:col-span-5">
            <h3 className="text-lg font-bold text-white">
              {isHe ? "100% מקומי. 0% ענן." : "100% Local. 0% Cloud."}
            </h3>
            <p className="mt-1 text-sm text-zinc-400">
              {isHe
                ? "היסטוריית הגלישה שלך לעולם לא נשלחת לשום שרת. הכל רץ בבינארי Rust יחיד על המכשיר."
                : "Your browsing history never leaves your device. Everything runs in a single Rust binary."}
            </p>

            <div className="mt-7 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.07] bg-black/60 p-4">
                <div dir="ltr" className="font-mono text-2xl font-bold text-white">
                  0.3ms
                </div>
                <div className="mt-1 text-[11px] text-zinc-500">
                  {isHe ? "זמן בדיקת DNS מקומית" : "Local DNS lookup"}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/60 p-4">
                <div dir="ltr" className="font-mono text-2xl font-bold text-emerald-400">
                  &lt; 18MB
                </div>
                <div className="mt-1 text-[11px] text-zinc-500">
                  {isHe ? "צריכת זיכרון ברקע" : "Background RAM"}
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Card 4: Anti-Bypass Technical Matrix */}
          <SpotlightCard className="p-6 sm:p-7 lg:col-span-7">
            <h3 className="text-lg font-bold text-white">
              {isHe ? "אכיפה ברמת מערכת ההפעלה" : "OS-Level Anti-Bypass Enforcement"}
            </h3>
            <p className="mt-1 text-sm text-zinc-400">
              {isHe
                ? "חוסם אוטומטית DNS חיצוני, DoH בדפדפנים ושרתי עקיפה כדי שהסינון יישאר יציב."
                : "Automatically locks down browser DoH, external DNS ports, and bypass resolvers."}
            </p>

            <div className="mt-6 divide-y divide-white/[0.07] rounded-xl border border-white/[0.07] bg-black/60">
              {defenseRows.map((row) => (
                <div
                  key={row.name}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="flex items-center gap-2.5 text-xs font-medium text-white">
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{row.name}</span>
                  </div>
                  <span dir="ltr" className="font-mono text-[11px] text-zinc-500">
                    {row.target}
                  </span>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
