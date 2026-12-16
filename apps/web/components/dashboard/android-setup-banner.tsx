"use client";

interface AndroidSetupBannerProps {
  isHe: boolean;
}

export function AndroidSetupBanner({ isHe }: AndroidSetupBannerProps) {
  return (
    <details
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-control)",
      }}
      className="group border px-4 py-3 text-[13px]"
    >
      <summary
        style={{ color: "var(--fg)" }}
        className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold select-none"
      >
        <span>
          {isHe
            ? "מדריך קצר להתקנה והפעלה באנדרואיד"
            : "Quick Android Install & Activation Guide"}
        </span>
        <span
          style={{ color: "var(--fg-dim)" }}
          className="text-[12px] font-normal transition-transform group-open:rotate-180"
        >
          ▾
        </span>
      </summary>
      <div className="mt-2.5 space-y-2.5 border-t border-[var(--border)] pt-2.5">
        <p style={{ color: "var(--fg-muted)" }} className="leading-relaxed">
          {isHe
            ? "1. הורידו והתקינו את האפליקציה (אם מופיעה הודעת Play Protect לחצו «פרטים נוספים» ← «להתקין בכל זאת»). 2. פתחו את שומר+, התחברו ולחצו «הפעל הגנה עכשיו» — מכאן כל שינוי באתר מתעדכן אוטומטית תוך 15 שניות."
            : "1. Download & install the APK (if Play Protect appears, tap More details → Install anyway). 2. Open Shomer+, sign in, and tap Activate Protection — all dashboard changes sync automatically every 15 seconds."}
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
            {isHe
              ? "הורדת גרסה מלאה (כולל חסימת ערוצי וואטסאפ — APK)"
              : "Download Full APK (with WhatsApp Channel Guard)"}
          </a>
        </div>
      </div>
    </details>
  );
}
