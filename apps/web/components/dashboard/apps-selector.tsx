"use client";

import React, { useMemo, useState } from "react";
import { Check, RotateCcw, Search } from "lucide-react";
import { ESSENTIAL_APPS, type AppGroup } from "@/lib/app-catalog";

interface AppsSelectorProps {
  isHe: boolean;
  allowedAppIds: string[];
  onToggle: (id: string) => void;
  onResetBusiness: () => void;
}

const GROUPS: Array<{ id: "all" | AppGroup; he: string; en: string }> = [
  { id: "all", he: "הכל (57)", en: "All (57)" },
  { id: "comm", he: "תקשורת ועבודה", en: "Work & Chat" },
  { id: "nav", he: "ניווט ותחבורה", en: "Navigation" },
  { id: "bank_il", he: "בנקים ישראל", en: "Israel Banks" },
  { id: "bank_us", he: "בנקים ארה\"ב", en: "US Banks" },
  { id: "health_gov", he: "בריאות וממשלה", en: "Health & Gov" },
  { id: "daily", he: "יומיומי ושימושי", en: "Daily & Shopping" },
];

export function AppsSelector({
  isHe,
  allowedAppIds,
  onToggle,
  onResetBusiness,
}: AppsSelectorProps) {
  const dir = isHe ? "rtl" : "ltr";
  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState<"all" | AppGroup>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ESSENTIAL_APPS.filter((app) => {
      if (activeGroup !== "all" && app.group !== activeGroup) return false;
      if (!q) return true;
      return (
        app.nameHe.toLowerCase().includes(q) ||
        app.nameEn.toLowerCase().includes(q) ||
        app.iosBundleId.toLowerCase().includes(q)
      );
    });
  }, [query, activeGroup]);

  return (
    <div dir={dir} className="space-y-5">
      {/* Search + Reset Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2"
            style={{ color: "var(--fg-dim)" }}
          />
          <input
            type="text"
            dir={dir}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isHe
                ? "חפש אפליקציה (למשל: בנק לאומי, Waze, Chase, מכבי, Wolt)..."
                : "Search apps (e.g. Waze, Chase, Venmo, Bank Leumi, Zoom)..."
            }
            className="shomer-input w-full py-2.5 ps-10 pe-4 text-[13.5px]"
          />
        </div>
        <button
          type="button"
          onClick={onResetBusiness}
          className="t3-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[12.5px] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{isHe ? "ברירת מחדל עסקית" : "Business Default"}</span>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {GROUPS.map((g) => {
          const active = activeGroup === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGroup(g.id)}
              style={{
                backgroundColor: active ? "var(--inv-bg)" : "var(--bg-card)",
                color: active ? "var(--inv-fg)" : "var(--fg-muted)",
                borderColor: active ? "var(--inv-bg)" : "var(--border)",
              }}
              className="rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer"
            >
              {isHe ? g.he : g.en}
            </button>
          );
        })}
      </div>

      {/* Filtered App Pills */}
      {filtered.length === 0 ? (
        <p style={{ color: "var(--fg-dim)" }} className="py-8 text-center text-[13.5px]">
          {isHe ? "לא נמצאו אפליקציות התואמות לחיפוש." : "No apps matched your search."}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {filtered.map((app) => {
            const checked = allowedAppIds.includes(app.id);
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onToggle(app.id)}
                style={{
                  backgroundColor: checked ? "var(--brand-soft)" : "var(--bg-card)",
                  borderColor: checked ? "var(--brand)" : "var(--border)",
                  color: checked ? "var(--fg)" : "var(--fg-muted)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="inline-flex items-center gap-2 border px-3.5 py-2 text-[13px] font-medium transition-all hover:border-[var(--border-strong)] cursor-pointer"
              >
                {checked && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--brand)" }} />}
                <span>{isHe ? app.nameHe : app.nameEn}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
