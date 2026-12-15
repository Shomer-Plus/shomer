"use client";

import React from "react";
import { Check, Sparkles, Tv } from "lucide-react";
import {
  PROTECTION_PROFILES,
  type ProtectionProfileId,
} from "@/lib/domain/protection-profiles";

interface ProtectionProfileBarProps {
  isHe: boolean;
  activePreset: ProtectionProfileId;
  allowKosherTube: boolean;
  onSelectPreset: (preset: ProtectionProfileId) => void;
  onToggleKosherTube: (next: boolean) => void;
}

export function ProtectionProfileBar({
  isHe,
  activePreset,
  allowKosherTube,
  onSelectPreset,
  onToggleKosherTube,
}: ProtectionProfileBarProps) {
  const activeMeta = PROTECTION_PROFILES.find((p) => p.id === activePreset);

  return (
    <div
      data-tour="profile-bar"
      className="space-y-4 pb-6"
      style={{ borderBottom: "1px solid var(--border)" }}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" style={{ color: "var(--brand)" }} />
          <span
            className="text-[13px] font-semibold tracking-tight"
            style={{ color: "var(--fg)" }}
          >
            {isHe ? "פרופיל מהיר (בלחיצה אחת)" : "Quick Protection Profile"}
          </span>
        </div>
        {activeMeta && (
          <span className="text-[12.5px]" style={{ color: "var(--fg-dim)" }}>
            {isHe ? activeMeta.descriptionHe : activeMeta.descriptionEn}
          </span>
        )}
      </div>

      {/* Sleek Segmented Pill Strip — zero heavy double-boxes */}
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
