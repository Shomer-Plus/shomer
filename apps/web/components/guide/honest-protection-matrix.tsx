"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

export function HonestProtectionMatrix() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  const rows = [
    {
      platformHe: "Android · התקנת Device Owner (קוד QR)",
      platformEn: "Android · Device Owner (QR Setup)",
      levelHe: "הגנה מרבית לילדים ונוער",
      levelEn: "Maximum Lock for Kids & Teens",
      detailHe:
        "מונע הסרת האפליקציה או כיבוי VPN/נגישות, חוסם אפליקציות וחנויות אופליין, מסנן DNS מקומית (Split-Tunnel VPN ללא שרת חיצוני), מסיר גוגל תמונות ו־AI, וחוסם ערוצי וואטסאפ.",
      detailEn:
        "Prevents uninstall or VPN/Accessibility disable, locks apps & stores offline, filters DNS locally via split-tunnel VPN (no remote proxy), strips Google Images & AI, and guards WhatsApp Channels.",
      recommended: true,
    },
    {
      platformHe: "Android · התקנת APK רגילה",
      platformEn: "Android · Standard APK Install",
      levelHe: "מעולה למבוגרים וטלפון עסקי",
      levelEn: "Great for Adults & Business Phones",
      detailHe:
        "כולל סינון DNS מקומי ב-Split-Tunnel VPN, חסימת אפליקציות וערוצי וואטסאפ — אך ללא Device Owner משתמש עם גישה להגדרות יכול להסיר ידנית.",
      detailEn:
        "Includes local split-tunnel VPN DNS filtering, app blocking, and WhatsApp Channel Guard — though without Device Owner a user with Settings access can uninstall manually.",
      recommended: false,
    },
    {
      platformHe: "Windows · תוכנת Shomer.exe",
      platformEn: "Windows · Shomer.exe Desktop",
      levelHe: "הגנת DNS מקומית (מצב משתמש / User-Mode)",
      levelEn: "Local DNS Shield (User-Mode Desktop App)",
      detailHe:
        "מסנן DNS מקומית, אוכף SafeSearch ונועל עקיפות DoH בדפדפנים עם כפתור איפוס חירום מובנה. בשקיפות: פועל כרגע כאפליקציית User-Mode (ניתן לסגירה ע״י משתמש עם הרשאות מנהל; שירות LocalSystem מוגן בפיתוח).",
      detailEn:
        "Filters DNS locally, enforces SafeSearch, and blocks browser DoH bypass with a built-in 1-click Emergency Reset. Honest note: currently runs as a user-mode desktop app (closable by an admin user; protected LocalSystem service is on the roadmap).",
      recommended: false,
    },
    {
      platformHe: "iPhone / iPad / macOS (פרופיל .mobileconfig DoH)",
      platformEn: "iPhone / iPad / macOS (.mobileconfig DoH Profile)",
      levelHe: "סינון DoH מוצפן לכל משפחה (/api/doh)",
      levelEn: "Per-Family Encrypted DoH (/api/doh)",
      detailHe:
        "מפנה לכתובת DoH אישית של המשפחה (/api/doh/[token]) החוסמת אתרי מבוגרים, הימורים, CNAME Cloaking ו-DNS Rebinding ואוכפת SafeSearch ללא רישום לוגים. הפרופיל הוא קובץ .mobileconfig (ללא חתימת PKCS#7); ללא Apple Supervised MDM לא ניתן לנעול אפליקציות צד שלישי או למנוע הסרה ידנית.",
      detailEn:
        "Routes DNS to your per-family encrypted DoH endpoint (/api/doh/[token]) with adult/gambling filtering, CNAME uncloaking, DNS rebinding protection, and Zero-Log SafeSearch. Delivered as an unsigned .mobileconfig profile; without Apple Supervised MDM, iOS cannot lock third-party apps or prevent manual removal.",
      recommended: false,
    },
  ];

  return (
    <section
      aria-label={isHe ? "שקיפות מלאה: מה שומר+ חוסם בכל מכשיר" : "Full Transparency Matrix"}
      className="mx-auto max-w-[1040px] px-5 pb-16 sm:px-8"
    >
      <div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-[#a3e635]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--fg)] sm:text-[26px]">
              {isHe
                ? "שקיפות מלאה להורים: מה חסום בכל מכשיר (ומה חובה לדעת)"
                : "Honest Parent Transparency: Exact Protection Per Platform"}
            </h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-[var(--fg-muted)]">
              {isHe
                ? "אנחנו לא מוכרים אשליות. כדי להגן באמת על העיניים של הילדים בבית, חשוב לדעת בדיוק מה כל פלטפורמה מאפשרת:"
                : "No marketing hype. To truly protect children at home, here is exactly what each operating system enforces:"}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
          {rows.map((row) => (
            <div
              key={row.platformEn}
              className={`rounded-2xl border p-4.5 ${
                row.recommended
                  ? "border-emerald-500/40 bg-emerald-500/[0.04]"
                  : "border-[var(--border)] bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14.5px] font-bold text-[var(--fg)]">
                  {isHe ? row.platformHe : row.platformEn}
                </span>
                {row.recommended ? (
                  <Lock className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#a3e635]" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--fg-dim)]" />
                )}
              </div>
              <div className="mt-1 text-[12px] font-semibold text-emerald-700 dark:text-[#34d399]">
                {isHe ? row.levelHe : row.levelEn}
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--fg-muted)]">
                {isHe ? row.detailHe : row.detailEn}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-[13px] leading-relaxed text-[var(--fg-muted)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            {isHe
              ? "חשוב לדעת על אפליקציות מוצפנות (טלגרם, אינסטגרם, X, דפדפני VPN כמו Opera): שום סינון בעולם לא יכול לסנן תמונות בתוך האפליקציות האלו בגלל SSL Pinning. לכן במכשירי ילדים חובה להשאיר אותן ואת חנויות האפליקציות חסומות."
              : "Important note on SSL-pinned apps (Telegram, Instagram, X, Opera VPN browser): no filter in the world can inspect images inside these apps due to SSL pinning. On children's devices, keep these apps and app stores blocked."}
          </p>
        </div>
      </div>
    </section>
  );
}
