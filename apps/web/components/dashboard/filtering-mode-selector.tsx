"use client";

import React from "react";
import { Cloud, Cpu, Lock, Server } from "lucide-react";
import {
  FILTERING_MODE_OPTIONS,
  type FilteringMode,
} from "@/lib/domain/filtering-mode";

interface FilteringModeSelectorProps {
  isHe: boolean;
  filteringMode: FilteringMode;
  customProxyUrl: string;
  onChangeMode: (mode: FilteringMode) => void;
  onChangeCustomProxyUrl: (url: string) => void;
}

const MODE_ICONS: Record<FilteringMode, React.ComponentType<{ className?: string }>> = {
  local_on_device: Cpu,
  cloud_zero_log_doh: Cloud,
  cloud_deep_proxy: Server,
};

export function FilteringModeSelector({
  isHe,
  filteringMode,
  customProxyUrl,
  onChangeMode,
  onChangeCustomProxyUrl,
}: FilteringModeSelectorProps) {
  return (
    <section
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-card)",
      }}
      className="border p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 style={{ color: "var(--fg)" }} className="text-[14.5px] font-semibold">
            {isHe ? "מנוע הסינון (מקומי מול ענן ללא לוגים)" : "Filtering Engine Mode (Local vs Zero-Log Cloud)"}
          </h3>
          <p style={{ color: "var(--fg-muted)" }} className="mt-0.5 text-[12px]">
            {isHe
              ? "קוד פתוח ושקוף: בכל מצב שומר+ אינה שומרת לוגים או היסטוריית גלישה."
              : "100% open-source Zero-Log guarantee: Shomer+ never stores browsing history in any mode."}
          </p>
        </div>
        <span
          style={{
            backgroundColor: "var(--brand-soft)",
            color: "var(--brand)",
          }}
          className="inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
        >
          <Lock className="h-3 w-3" />
          <span>{isHe ? "אפס לוגים מאומת" : "Verified Zero-Log"}</span>
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {FILTERING_MODE_OPTIONS.map((opt) => {
          const active = filteringMode === opt.id;
          const Icon = MODE_ICONS[opt.id];
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChangeMode(opt.id)}
              style={{
                backgroundColor: active ? "var(--brand-soft)" : "var(--bg-subtle)",
                borderColor: active ? "var(--brand)" : "var(--border)",
              }}
              className="flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 text-start transition-colors hover:border-[var(--brand)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className="h-4 w-4 shrink-0"
                  />
                  <span
                    style={{
                      backgroundColor: active ? "var(--brand)" : "var(--bg-card)",
                      color: active ? "#ffffff" : "var(--fg-dim)",
                    }}
                    className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  >
                    {isHe ? opt.badgeHe : opt.badgeEn}
                  </span>
                </div>
                <div
                  style={{ color: "var(--fg)" }}
                  className="mt-2.5 text-[13.5px] font-semibold"
                >
                  {isHe ? opt.titleHe : opt.titleEn}
                </div>
                <p
                  style={{ color: "var(--fg-muted)" }}
                  className="mt-1 text-[11.5px] leading-relaxed"
                >
                  {isHe ? opt.descHe : opt.descEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {filteringMode === "cloud_deep_proxy" && (
        <div className="mt-3.5">
          <label
            style={{ color: "var(--fg-muted)" }}
            className="block text-[12px] font-semibold"
          >
            {isHe
              ? "כתובת שרת הפרוקסי העמוק (HTTPS — הרצה עצמית ב-Docker)"
              : "Self-Hosted Deep Proxy URL (HTTPS)"}
          </label>
          <input
            type="url"
            dir="ltr"
            value={customProxyUrl}
            onChange={(e) => onChangeCustomProxyUrl(e.target.value)}
            placeholder="https://proxy.your-domain.com"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border)",
              color: "var(--fg)",
            }}
            className="mt-1.5 w-full rounded-lg border px-3 py-2 font-mono text-[12.5px] outline-none focus:border-[var(--brand)]"
          />
        </div>
      )}
    </section>
  );
}
