"use client";

import React from "react";
import { Check, Image as ImageIcon, ImageOff, Info, Shield, Tv } from "lucide-react";
import {
  PROTECTION_PROFILES,
  type ProtectionProfileId,
} from "@/lib/domain/protection-profiles";

interface ProtectionProfileBarProps {
  isHe: boolean;
  activePreset: ProtectionProfileId;
  allowKosherTube: boolean;
  blockAllImages: boolean;
  onSelectPreset: (preset: ProtectionProfileId) => void;
  onToggleKosherTube: (next: boolean) => void;
  onToggleBlockAllImages: (next: boolean) => void;
}

export function ProtectionProfileBar({
  isHe,
  activePreset,
  allowKosherTube,
  blockAllImages,
  onSelectPreset,
  onToggleKosherTube,
  onToggleBlockAllImages,
}: ProtectionProfileBarProps) {
  const activeMeta = PROTECTION_PROFILES.find((p) => p.id === activePreset);

  return (
    <div
      data-tour="profile-bar"
      className="space-y-5 pb-6"
      style={{ borderBottom: "1px solid var(--border)" }}
    >
      {/* Header row — clean Shield icon, zero AI sparkle stars */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4" style={{ color: "var(--brand)" }} />
          <span
            className="text-[13px] font-semibold tracking-tight"
            style={{ color: "var(--fg)" }}
          >
            {isHe ? "פרופיל הגנה מהיר" : "Quick Protection Profile"}
          </span>
        </div>
        {activeMeta && (
          <span className="text-[12.5px]" style={{ color: "var(--fg-dim)" }}>
            {isHe ? activeMeta.descriptionHe : activeMeta.descriptionEn}
          </span>
        )}
      </div>

      {/* Sleek Segmented Pill Strip */}
      <div
        className="grid grid-cols-2 gap-1.5 rounded-xl p-1 sm:grid-cols-4"
        style={{ backgroundColor: "var(--bg-subtle)" }}
      >
        {PROTECTION_PROFILES.map((profile) => {
          const isActive = activePreset === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => onSelectPreset(profile.id)}
              className="flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: isActive ? "var(--bg-elev)" : "transparent",
                color: isActive ? "var(--fg)" : "var(--fg-muted)",
                boxShadow: isActive ? "0 1px 3px rgba(0, 0, 0, 0.14)" : "none",
                border: isActive ? "1px solid var(--border-strong)" : "1px solid transparent",
              }}
            >
              {isActive && (
                <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--brand)" }} />
              )}
              <span>{isHe ? profile.labelHe : profile.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Deterministic On-Device Image Policy + Honest Disclaimer */}
      <div
        className="space-y-3 rounded-xl border p-4"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-semibold" style={{ color: "var(--fg)" }}>
            {isHe ? "מדיניות הצגת תמונות באתרים" : "Website Image Display Policy"}
          </span>
          <span className="text-[11.5px]" style={{ color: "var(--fg-dim)" }}>
            {isHe ? "פועל 100% מקומית — ללא AI בענן" : "100% on-device — zero cloud AI"}
          </span>
        </div>

        <div
          className="grid grid-cols-1 gap-1.5 rounded-xl p-1 sm:grid-cols-2"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        >
          <button
            type="button"
            onClick={() => onToggleBlockAllImages(true)}
            className="flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: blockAllImages ? "var(--bg-elev)" : "transparent",
              color: blockAllImages ? "var(--fg)" : "var(--fg-muted)",
              border: blockAllImages ? "1px solid var(--border-strong)" : "1px solid transparent",
              boxShadow: blockAllImages ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
            }}
          >
            <ImageOff
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: blockAllImages ? "var(--brand)" : "var(--fg-dim)" }}
            />
            <span>{isHe ? "חסימת תמונות גוגל ותמונות ממוזערות" : "Block Google Images & thumbnails"}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleBlockAllImages(false)}
            className="flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: !blockAllImages ? "var(--bg-elev)" : "transparent",
              color: !blockAllImages ? "var(--fg)" : "var(--fg-muted)",
              border: !blockAllImages ? "1px solid var(--border-strong)" : "1px solid transparent",
              boxShadow: !blockAllImages ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
            }}
          >
            <ImageIcon
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: !blockAllImages ? "var(--brand)" : "var(--fg-dim)" }}
            />
            <span>{isHe ? "אפשר תמונות באתרים מאושרים" : "Allow images on allowed sites"}</span>
          </button>
        </div>

        {/* Explicit, Honest Disclaimer */}
        <div
          className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-[12px] leading-relaxed"
          style={{
            backgroundColor: blockAllImages
              ? "var(--brand-soft)"
              : "rgba(245, 158, 11, 0.10)",
            color: "var(--fg-muted)",
            border: blockAllImages
              ? "1px solid rgba(16, 185, 129, 0.25)"
              : "1px solid rgba(245, 158, 11, 0.28)",
          }}
        >
          <Info
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            style={{ color: blockAllImages ? "var(--brand)" : "#f59e0b" }}
          />
          <span>
            {blockAllImages
              ? isHe
                ? "מצב מחמיר (DNS מקומי): חוסם את תמונות גוגל ושרתי תמונות ממוזערות (images.google.* / encrypted-tbn*.gstatic.com) ואוכף SafeSearch מחמיר — פועל מקומית בלי AI ובלי ענן."
                : "Strict DNS mode: blocks Google Images & thumbnail CDNs (images.google.* / encrypted-tbn*.gstatic.com) and enforces strict SafeSearch locally without cloud AI."
              : isHe
                ? "הצהרת שקיפות: בחירה באפשרות זו מאפשרת תמונות בתוך האתרים המאושרים (ללא סינון תמונות פרטני בענן). אתרים חסומים וחיפוש בטוח נשארים חסומים."
                : "Transparency notice: enabling this allows images inside permitted websites (without cloud AI per-image filtering). Blocked sites and SafeSearch remain enforced."}
          </span>
        </div>
      </div>

      {/* Sleek Inline KosherTube Switch */}
      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <Tv className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium" style={{ color: "var(--fg)" }}>
              {isHe ? "אפשר KosherTube בלבד" : "Allow KosherTube only"}
            </div>
            <div className="text-[12px]" style={{ color: "var(--fg-dim)" }}>
              {isHe
                ? "פותח גישה ל-KosherTube תוך שמירה על חסימה מלאה של YouTube רגיל"
                : "Permits KosherTube while keeping standard YouTube completely blocked"}
            </div>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={allowKosherTube}
          onClick={() => onToggleKosherTube(!allowKosherTube)}
          className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
          style={{
            backgroundColor: allowKosherTube ? "var(--brand)" : "var(--bg-subtle)",
            border: "1px solid var(--border-strong)",
          }}
        >
          <span
            className="inline-block h-4 w-4 rounded-full bg-white shadow transition-transform"
            style={{
              transform: allowKosherTube
                ? isHe
                  ? "translateX(-22px)"
                  : "translateX(22px)"
                : isHe
                  ? "translateX(-3px)"
                  : "translateX(3px)",
            }}
          />
        </button>
      </div>
    </div>
  );
}
