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
      <div className="mt-2.5 space-y-2 border-t border-[var(--border)] pt-2.5">
        <p style={{ color: "var(--fg-muted)" }} className="leading-relaxed">
          {isHe
            ? "1. הורידו והתקינו את האפליקציה (אם מופיעה הודעת Play Protect לחצו «פרטים נוספים» ← «להתקין בכל זאת»). 2. פתחו את שומר+, התחברו ולחצו «הפעל הגנה עכשיו» — מכאן כל שינוי באתר מתעדכן אוטומטית תוך 15 שניות."
            : "1. Download & install the APK (if Play Protect appears, tap More details → Install anyway). 2. Open Shomer+, sign in, and tap Activate Protection — all dashboard changes sync automatically every 15 seconds."}
        </p>
      </div>
    </details>
  );
}
