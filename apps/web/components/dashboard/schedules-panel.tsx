"use client";

import React from "react";
import { BookOpen, Clock, Moon, Shield, Sun } from "lucide-react";
import {
  DEFAULT_SCHEDULE_PRESETS,
  type ScheduleMode,
  type ScheduleRule,
} from "@/lib/domain/schedules";

interface SchedulesPanelProps {
  isHe: boolean;
  schedules: ScheduleRule[];
  onChange: (next: ScheduleRule[]) => void;
}

const DAY_LABELS_HE = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"] as const;
const DAY_LABELS_EN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function modeLabel(mode: ScheduleMode, isHe: boolean): string {
  switch (mode) {
    case "block_social":
      return isHe ? "חסימת רשתות חברתיות ווידאו" : "Block Social & Video";
    case "strict_focus":
      return isHe ? "מצב מיקוד (לימודים ועבודה)" : "Deep Study / Work Focus";
    case "full_lock":
      return isHe ? "נעילה מלאה (שבת וחג)" : "Full Quiet Lock";
  }
}

function presetIcon(id: string) {
  if (id === "bedtime") return Moon;
  if (id === "study_focus") return BookOpen;
  return Sun;
}

export function SchedulesPanel({ isHe, schedules, onChange }: SchedulesPanelProps) {
  // Always display the 3 canonical presets merged with any saved overrides
  const mergedRules: ScheduleRule[] = DEFAULT_SCHEDULE_PRESETS.map((preset) => {
    const saved = schedules.find((s) => s.id === preset.id);
    return saved ?? { ...preset, days: [...preset.days] };
  });

  const updateRule = (id: string, patch: Partial<ScheduleRule>) => {
    const next = mergedRules.map((r) => (r.id === id ? { ...r, ...patch } : r));
    onChange(next);
  };

  const toggleDay = (rule: ScheduleRule, dayIndex: number) => {
    const has = rule.days.includes(dayIndex);
    const nextDays = has
      ? rule.days.filter((d) => d !== dayIndex)
      : [...rule.days, dayIndex].sort((a, b) => a - b);
    updateRule(rule.id, { days: nextDays });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4" style={{ color: "var(--brand)" }} />
          <h3 className="text-[15px] font-semibold" style={{ color: "var(--fg)" }}>
            {isHe ? "שעות שקט, לימודים ושבת" : "Quiet Hours, Study & Shabbat"}
          </h3>
        </div>
        <span className="text-[12px]" style={{ color: "var(--fg-dim)" }}>
          {isHe
            ? "נאכף מקומית על המכשיר — עובד גם ללא אינטרנט"
            : "Evaluated locally on-device — works offline"}
        </span>
      </div>

      <div className="space-y-3.5">
        {mergedRules.map((rule) => {
          const Icon = presetIcon(rule.id);
          return (
            <div
              key={rule.id}
              style={{
                backgroundColor: rule.enabled ? "var(--brand-soft)" : "var(--bg-card)",
                borderColor: rule.enabled ? "var(--brand)" : "var(--border)",
                borderRadius: "var(--radius-card)",
              }}
              className="border p-5 transition-colors"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: rule.enabled ? "var(--bg-elev)" : "var(--bg-subtle)",
                      color: rule.enabled ? "var(--brand)" : "var(--fg-muted)",
                    }}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? rule.labelHe : rule.labelEn}
                    </div>
                    <div className="mt-0.5 text-[12.5px]" style={{ color: "var(--fg-muted)" }}>
                      {modeLabel(rule.mode, isHe)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.enabled}
                  onClick={() => updateRule(rule.id, { enabled: !rule.enabled })}
                  className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
                  style={{
                    backgroundColor: rule.enabled ? "var(--brand)" : "var(--bg-subtle)",
                    border: "1px solid var(--border-strong)",
                  }}
                >
                  <span
                    className="inline-block h-4 w-4 rounded-full bg-white shadow transition-transform"
                    style={{
                      transform: rule.enabled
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

              {/* Time Range & Day Selector */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 pt-3.5" style={{ borderTop: "1px solid var(--border)" }}>
                <div className="flex items-center gap-2 text-[13px]">
                  <span style={{ color: "var(--fg-dim)" }}>{isHe ? "מ-" : "From"}</span>
                  <input
                    type="time"
                    dir="ltr"
                    value={rule.startTime}
                    onChange={(e) => updateRule(rule.id, { startTime: e.target.value })}
                    className="shomer-input px-2.5 py-1.5 text-[13px] font-mono"
                  />
                  <span style={{ color: "var(--fg-dim)" }}>{isHe ? "עד" : "to"}</span>
                  <input
                    type="time"
                    dir="ltr"
                    value={rule.endTime}
                    onChange={(e) => updateRule(rule.id, { endTime: e.target.value })}
                    className="shomer-input px-2.5 py-1.5 text-[13px] font-mono"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(isHe ? DAY_LABELS_HE : DAY_LABELS_EN).map((lbl, idx) => {
                    const active = rule.days.includes(idx);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleDay(rule, idx)}
                        style={{
                          backgroundColor: active ? "var(--inv-bg)" : "var(--bg-elev)",
                          color: active ? "var(--inv-fg)" : "var(--fg-muted)",
                          borderColor: active ? "var(--inv-bg)" : "var(--border)",
                        }}
                        className="inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 text-[11.5px] font-semibold transition-colors cursor-pointer"
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Anti-Lockout Guarantee Notice */}
      <div
        className="flex items-start gap-2.5 rounded-xl border p-3.5 text-[12.5px] leading-relaxed"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
          color: "var(--fg-dim)",
        }}
      >
        <Shield className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
        <span>
          {isHe
            ? "גם במצב נעילה מלאה, אתר שומר+ ושירותי חירום ובריאות ישראליים נשארים זמינים תמיד."
            : "Even during Full Quiet Lock, Shomer+ recovery and essential emergency services always stay reachable."}
        </span>
      </div>
    </div>
  );
}
