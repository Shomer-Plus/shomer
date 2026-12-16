"use client";

import { useState } from "react";
import { ChevronDown, Download, Smartphone } from "lucide-react";

interface AndroidSetupBannerProps {
  isHe: boolean;
}

export function AndroidSetupBanner({ isHe }: AndroidSetupBannerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-control)",
      }}
      className="border text-[13px] transition-colors"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{ color: "var(--fg)" }}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-start font-semibold select-none transition-colors hover:bg-[var(--bg-elev)]/60"
      >
        <span className="flex items-center gap-2">
          <Smartphone
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--brand)" }}
          />
          <span>
            {isHe
              ? "מדריך קצר להתקנה והפעלה באנדרואיד (ופירוט מול iOS)"
              : "Quick Android Install & Activation Guide (and iOS comparison)"}
          </span>
        </span>
        <span
          style={{
            backgroundColor: "var(--bg-elev)",
            borderColor: "var(--border)",
            color: "var(--fg-muted)",
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="space-y-2.5 border-t border-[var(--border)] px-4 py-3">
            <p style={{ color: "var(--fg-muted)" }} className="leading-relaxed">
              {isHe
                ? "1. הורידו והתקינו את האפליקציה (אם מופיעה הודעת Play Protect לחצו «פרטים נוספים» ← «להתקין בכל זאת»). 2. פתחו את שומר+, התחברו והפעילו הגנה + הגנת הסרה (Device Admin) — מכאן כל שינוי באתר מסונכרן אוטומטית ונאכף גם ללא אינטרנט."
                : "1. Download & install the APK (if Play Protect appears, tap More details → Install anyway). 2. Open Shomer+, sign in, and enable Protection + Uninstall Protection (Device Admin) — all dashboard changes sync automatically and enforce even offline."}
            </p>
            <p
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border)",
                color: "var(--fg-muted)",
              }}
              className="rounded-lg border px-3 py-2 text-[12px] leading-relaxed"
            >
              <strong style={{ color: "var(--fg)" }}>
                {isHe ? "אנדרואיד לעומת אפל (iOS): " : "Android vs. Apple (iOS): "}
              </strong>
              {isHe
                ? "באנדרואיד שומר+ שולט ברמת המערכת — חוסם פתיחת אפליקציות וחנויות אפליקציות גם אופליין, מגן מפני הסרה ומסנן ערוצי וואטסאפ ודפדפנים. במכשירי Apple (iOS) המערכת של אפל חוסמת אפליקציות צד ג' מלנעול אפליקציות אחרות או את ה-App Store ללא מצב Supervised (MDM), ולכן באייפון הסינון פועל באמצעות פרופיל DNS מוצפן."
                : "On Android, Shomer+ enforces at the OS level — offline app & Play Store lock, anti-tamper uninstall protection, WhatsApp Channel Guard, and browser filtering. On standard Apple iOS, OS sandboxing restricts third-party app/App Store locking (requires Supervised MDM), so iOS protection runs via encrypted DNS profile."}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href="https://github.com/Shomer-Plus/shomer/releases/download/v0.0.1/shomer-release.apk"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  borderColor: "var(--brand)",
                  color: "var(--brand)",
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-opacity hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                {isHe
                  ? "הורדת גרסה מלאה לאנדרואיד (APK)"
                  : "Download Full Android APK"}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
