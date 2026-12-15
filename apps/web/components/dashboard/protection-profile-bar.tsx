"use client";

import React from "react";
import { Check, ImageOff, Shield, Tv } from "lucide-react";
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

function ToggleSwitch({
  checked,
  isHe,
  label,
  onToggle,
}: {
  checked: boolean;
  isHe: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onToggle}
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
      style={{
        backgroundColor: checked ? "var(--brand)" : "var(--bg-subtle)",
        border: checked ? "1px solid var(--brand)" : "1px solid var(--border-strong)",
      }}
    >
      <span
        className="inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform"
        style={{
          transform: checked
            ? isHe
              ? "translateX(-22px)"
              : "translateX(22px)"
            : isHe
              ? "translateX(-3px)"
              : "translateX(3px)",
        }}
      />
    </button>
  );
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
      className="space-y-4 pb-5"
      style={{ borderBottom: "1px solid var(--border)" }}
    >
      {/* Header row */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
          <span
            className="text-[13.5px] font-semibold tracking-tight"
            style={{ color: "var(--fg)" }}
          >
            {isHe ? "רמת הגנה" : "Protection Profile"}
          </span>
        </div>
        {activeMeta && (
          <p className="text-[12.5px] leading-relaxed" style={{ color: "var(--fg-dim)" }}>
            {isHe ? activeMeta.descriptionHe : activeMeta.descriptionEn}
          </p>
        )}
      </div>

      {/* Distinct Radio Selection Cards (NOT pill tabs — completely separate visual hierarchy) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {PROTECTION_PROFILES.map((profile) => {
          const isActive = activePreset === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => onSelectPreset(profile.id)}
              className="flex items-start justify-between gap-3 rounded-2xl border p-4 text-start transition-all cursor-pointer"
              style={{
                backgroundColor: isActive ? "var(--brand-soft)" : "var(--bg-card)",
                borderColor: isActive ? "var(--brand)" : "var(--border)",
              }}
            >
              <div className="min-w-0 space-y-1">
                <div
                  className="text-[14px] font-semibold tracking-tight"
                  style={{ color: "var(--fg)" }}
                >
                  {isHe ? profile.labelHe : profile.labelEn}
                </div>
                <p
                  className="text-[12px] leading-relaxed"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {isHe ? profile.descriptionHe : profile.descriptionEn}
                </p>
              </div>
              <span
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                style={{
                  borderColor: isActive ? "var(--brand)" : "var(--border-strong)",
                  backgroundColor: isActive ? "var(--brand)" : "transparent",
                }}
              >
                {isActive && <Check className="h-3 w-3 text-white stroke-[3]" />}
              </span>
            </button>
          );
        })}
      </div>

      {/* Clean Minimalist Toggles (Zero nested boxes) */}
      <div
        className="divide-y rounded-2xl border px-4"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
          ["--tw-divide-opacity" as string]: "1",
        }}
      >
        {/* Google Images Toggle */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <ImageOff className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium" style={{ color: "var(--fg)" }}>
                {isHe ? "חסימת תמונות גוגל" : "Block Google Images"}
              </div>
              <div className="text-[12px] leading-snug" style={{ color: "var(--fg-dim)" }}>
                {isHe
                  ? "חוסם תמונות גוגל ותמונות ממוזערות מקומית ללא AI"
                  : "Blocks Google Images & thumbnails locally without cloud AI"}
              </div>
            </div>
          </div>
          <ToggleSwitch
            checked={blockAllImages}
            isHe={isHe}
            label={isHe ? "חסימת תמונות גוגל" : "Block Google Images"}
            onToggle={() => onToggleBlockAllImages(!blockAllImages)}
          />
        </div>

        {/* KosherTube Toggle */}
        <div
          className="flex items-center justify-between gap-4 py-3.5"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Tv className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium" style={{ color: "var(--fg)" }}>
                {isHe ? "אפשר KosherTube בלבד" : "Allow KosherTube only"}
              </div>
              <div className="text-[12px] leading-snug" style={{ color: "var(--fg-dim)" }}>
                {isHe
                  ? "פותח את KosherTube תוך חסימה מלאה של YouTube רגיל"
                  : "Permits KosherTube while keeping standard YouTube blocked"}
              </div>
            </div>
          </div>
          <ToggleSwitch
            checked={allowKosherTube}
            isHe={isHe}
            label={isHe ? "אפשר KosherTube בלבד" : "Allow KosherTube only"}
            onToggle={() => onToggleKosherTube(!allowKosherTube)}
          />
        </div>
      </div>
    </div>
  );
}
