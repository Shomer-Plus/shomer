"use client";

import React from "react";
import { Lock, ShieldCheck } from "lucide-react";
import {
  sanitizeBlockStats,
  summarizeBlockStats,
  type PrivacyBlockStats,
} from "@/lib/domain/block-stats";

interface PrivacyStatsCardProps {
  isHe: boolean;
  isDemo?: boolean;
  stats?: PrivacyBlockStats | null;
}

const DEMO_SAMPLE_STATS: PrivacyBlockStats = {
  counts: {
    social: 28,
    youtube: 14,
    images: 11,
    adult: 6,
    malware: 4,
    gambling: 0,
    custom: 2,
  },
  lastUpdatedAt: null,
};

export function PrivacyStatsCard({ isHe, isDemo = false, stats }: PrivacyStatsCardProps) {
  const effective = stats ? sanitizeBlockStats(stats) : isDemo ? DEMO_SAMPLE_STATS : sanitizeBlockStats(null);
  const summary = summarizeBlockStats(effective);

  return (
    <div
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-card)",
      }}
      className="border p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" style={{ color: "var(--brand)" }} />
          <span className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
            {isHe ? "סטטיסטיקת הגנה פרטית" : "Private Protection Summary"}
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
          style={{
            backgroundColor: "var(--brand-soft)",
            color: "var(--brand)",
          }}
        >
          <Lock className="h-3 w-3" />
          <span>{isHe ? "ללא שמירת היסטוריית גלישה" : "Zero browsing history stored"}</span>
        </span>
      </div>

      {summary.totalBlocked === 0 ? (
        <p className="text-[13px] leading-relaxed" style={{ color: "var(--fg-dim)" }}>
          {isHe
            ? "ברגע שהמכשיר יסתנכרן ויחסום ניסיונות גישה, יוצגו כאן מונים כלליים לפי קטגוריה בלבד — בלי לתעד אף אתר שגלשת אליו."
            : "Once this device syncs and blocks attempts, anonymous category counts will appear here — without ever logging visited websites."}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-baseline gap-2">
            <span
              className="text-2xl font-semibold tabular-nums"
              style={{ color: "var(--fg)" }}
            >
              {summary.totalBlocked}
            </span>
            <span className="text-[13px]" style={{ color: "var(--fg-muted)" }}>
              {isHe ? "ניסיונות גישה נחסמו מקומית על המכשיר" : "attempts blocked locally on-device"}
            </span>
          </div>

          <div className="space-y-2.5">
            {summary.breakdown.slice(0, 4).map((row) => (
              <div key={row.id} className="space-y-1">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span style={{ color: "var(--fg-muted)" }}>
                    {isHe ? row.labelHe : row.labelEn}
                  </span>
                  <span className="font-semibold tabular-nums" style={{ color: "var(--fg)" }}>
                    {row.count} ({row.percent}%)
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--bg-subtle)" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(6, row.percent)}%`,
                      backgroundColor: "var(--brand)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
