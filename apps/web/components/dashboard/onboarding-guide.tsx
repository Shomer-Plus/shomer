"use client";

import React from "react";
import { BookOpen, Check, Plus, ShieldCheck, Smartphone, X } from "lucide-react";

interface OnboardingGuideProps {
  isHe: boolean;
  isPersonal: boolean;
  deviceCount: number;
  hasLockedDevice: boolean;
  onAddDevice: () => void;
  onDismiss: () => void;
}

export function OnboardingGuide({
  isHe,
  isPersonal,
  deviceCount,
  hasLockedDevice,
  onAddDevice,
  onDismiss,
}: OnboardingGuideProps) {
  const steps = [
    {
      done: true,
      icon: Check,
      title: isHe
        ? isPersonal
          ? "1. החשבון האישי מוכן"
          : "1. החשבון המשפחתי מוכן"
        : isPersonal
          ? "1. Personal account ready"
          : "1. Family account ready",
      desc: isHe
        ? isPersonal
          ? "מצב אישי אידיאלי להגנה עצמית עם השהיית זמן — אפשר לעבור למשפחתי בכל רגע."
          : "מצב משפחתי מאפשר ניהול כמה מכשירים, קוד שותף ואישור בקשות פתיחה."
        : isPersonal
          ? "Personal mode pairs with Time-Delay lock — switch to Family anytime."
          : "Family mode lets you manage multiple devices with Guardian PIN & unlock approvals.",
    },
    {
      done: deviceCount > 0,
      icon: Smartphone,
      title: isHe ? "2. חבר את המכשיר הראשון" : "2. Pair your first device",
      desc: isHe
        ? "לחץ 'הוסף מכשיר', הורד את האפליקציה ל-Windows / Android / iPhone והזן את קוד החיבור (SHMR-XXXX)."
        : "Click 'Add device', install Shomer on Windows, Android, or iPhone, and enter the SHMR-XXXX code.",
      action:
        deviceCount === 0
          ? {
              label: isHe ? "הוסף מכשיר עכשיו" : "Add device now",
              onClick: onAddDevice,
            }
          : undefined,
    },
    {
      done: hasLockedDevice,
      icon: ShieldCheck,
      title: isHe ? "3. בחר פרופיל הגנה ונעילה" : "3. Choose profile & lock",
      desc: isHe
        ? "בחר בלחיצה 'עסקי כשר' או 'משפחה מוגנת', ובלשונית 'נעילה' הפעל קוד שותף או השהיית זמן."
        : "Pick 'Kosher Business' or 'Family Safe' in one click, then enable Guardian PIN or Time-Delay.",
    },
  ];

  const completed = steps.filter((s) => s.done).length;

  return (
    <div
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-card)",
      }}
      className="mb-8 border p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            style={{
              backgroundColor: "var(--brand-soft)",
              color: "var(--brand)",
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
          >
            <BookOpen className="h-4 w-4" />
          </span>
          <div>
            <h2
              style={{ color: "var(--fg)" }}
              className="text-[15px] font-semibold tracking-tight"
            >
              {isHe ? "מדריך התחלה מהירה — 3 צעדים להגנה מלאה" : "Quick-Start Guide — 3 Steps to Full Protection"}
            </h2>
            <p style={{ color: "var(--fg-dim)" }} className="text-[12.5px]">
              {isHe
                ? `${completed} מתוך 3 הושלמו · ניתן להסתיר ולהחזיר בכל עת מהתפריט`
                : `${completed} of 3 completed · Dismiss or reopen anytime from the sidebar`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          style={{ color: "var(--fg-dim)" }}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
        >
          <span>{isHe ? "הסתר מדריך" : "Hide guide"}</span>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.title}
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: step.done ? "var(--brand)" : "var(--border)",
                borderRadius: "var(--radius-control)",
              }}
              className="flex flex-col justify-between gap-3 border p-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    style={{ color: "var(--fg)" }}
                    className="text-[13.5px] font-semibold"
                  >
                    {step.title}
                  </span>
                  <span
                    style={{
                      backgroundColor: step.done ? "var(--brand-soft)" : "var(--bg-subtle)",
                      color: step.done ? "var(--brand)" : "var(--fg-dim)",
                    }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  >
                    {step.done ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : <Icon className="h-3.5 w-3.5" />}
                  </span>
                </div>
                <p
                  style={{ color: "var(--fg-muted)" }}
                  className="text-[12.5px] leading-relaxed"
                >
                  {step.desc}
                </p>
              </div>

              {step.action && (
                <button
                  type="button"
                  onClick={step.action.onClick}
                  style={{
                    backgroundColor: "var(--inv-bg)",
                    color: "var(--inv-fg)",
                    borderRadius: "var(--radius-btn)",
                  }}
                  className="inline-flex w-fit items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{step.action.label}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
