"use client";

import React from "react";
import { ShieldCheck, Sparkles, Tv } from "lucide-react";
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
  return (
    <div
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
      style={{
        borderColor: "var(--border)",
        background: "var(--bg-card)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-500" />
          <h3 className="text-sm font-semibold">
            {isHe ? "פרופילי הגנה בלחיצה אחת" : "One-Click Protection Profiles"}
          </h3>
        </div>
        <span className="text-xs opacity-70">
          {isHe
            ? "מגדיר אוטומטית אפליקציות, גוגל ללא תמונות וחסימת ערוצי וואטסאפ"
            : "Auto-configures apps, Google No-Images & WhatsApp Channels blocking"}
        </span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {PROTECTION_PROFILES.map((profile) => {
          const isActive = activePreset === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => onSelectPreset(profile.id)}
              className="rounded-xl border p-3 text-start transition-all"
              style={{
                borderColor: isActive ? "var(--brand)" : "var(--border)",
                background: isActive ? "var(--brand-soft)" : "var(--bg-elev)",
              }}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-sm font-semibold">
                  {isHe ? profile.labelHe : profile.labelEn}
                </span>
                {isActive && <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />}
              </div>
              <p className="mt-1 text-xs opacity-75 leading-relaxed">
                {isHe ? profile.descriptionHe : profile.descriptionEn}
              </p>
            </button>
          );
        })}
      </div>

      <label
        className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer"
        style={{ borderColor: "var(--border)", background: "var(--bg-elev)" }}
      >
        <div className="flex items-center gap-2.5">
          <Tv className="h-4 w-4 text-emerald-500 shrink-0" />
          <div>
            <div className="text-sm font-medium">
              {isHe ? "אפשר KosherTube בלבד" : "Allow KosherTube only"}
            </div>
            <div className="text-xs opacity-70">
              {isHe
                ? "פותח גישה ל-KosherTube תוך שמירה על חסימה מלאה של YouTube רגיל"
                : "Permits KosherTube while keeping standard YouTube completely blocked"}
            </div>
          </div>
        </div>
        <input
          type="checkbox"
          checked={allowKosherTube}
          onChange={(e) => onToggleKosherTube(e.target.checked)}
          className="h-4 w-4 accent-emerald-500"
        />
      </label>
    </div>
  );
}
