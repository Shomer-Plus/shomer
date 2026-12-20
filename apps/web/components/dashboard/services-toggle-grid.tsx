"use client";

import React, { useMemo, useState } from "react";
import { Search, ShieldBan, ShieldCheck, Sparkles } from "lucide-react";
import {
  resolveServiceStatus,
  SERVICES_CATALOG,
  type ServiceDefinition,
  type ServiceId,
  type ServiceStatus,
} from "@/lib/domain/services-catalog";
import { ServiceBrandIcon } from "@/components/svgl-icons";

interface ServicesToggleGridProps {
  isHe: boolean;
  level: string;
  enabledCategories: string[];
  blockedServices: string[];
  allowedServices: string[];
  hideAppStore: boolean;
  allowKosherTube?: boolean;
  onSetServiceBlocked: (serviceId: ServiceId, nextBlocked: boolean) => void;
}

type FilterId = "all" | "blocked" | "allowed";

/** Most-requested services first — what parents actually look for. */
const DISPLAY_PRIORITY: readonly ServiceId[] = [
  "gambling_betting",
  "youtube",
  "netflix",
  "tiktok",
  "instagram",
  "play_store",
  "whatsapp_channels",
  "facebook",
  "snapchat",
  "x_twitter",
  "spotify",
  "chatgpt_ai",
  "chrome_browser",
  "roblox",
];

function sortForDisplay(list: readonly ServiceDefinition[]): ServiceDefinition[] {
  const rank = (id: ServiceId) => {
    const idx = DISPLAY_PRIORITY.indexOf(id);
    return idx === -1 ? DISPLAY_PRIORITY.length : idx;
  };
  return [...list].sort((a, b) => rank(a.id) - rank(b.id));
}

function statusLine(status: ServiceStatus, isHe: boolean): string {
  switch (status.reason) {
    case "explicit_block":
      return isHe ? "חסום ידנית" : "Blocked manually";
    case "level":
      return isHe ? "חסום לפי רמת ההגנה" : "Blocked by protection level";
    case "category":
      return isHe ? "חסום לפי קטגוריה" : "Blocked by category";
    case "app_store_lock":
      return isHe ? "חסום — התקנת אפליקציות נעולה" : "Blocked — app installs locked";
    case "allowed_override":
      return isHe ? "מותר ידנית" : "Allowed manually";
    default:
      return isHe ? "מותר" : "Allowed";
  }
}

export function ServicesToggleGrid({
  isHe,
  level,
  enabledCategories,
  blockedServices,
  allowedServices,
  hideAppStore,
  allowKosherTube = false,
  onSetServiceBlocked,
}: ServicesToggleGridProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");

  const rows = useMemo(
    () =>
      sortForDisplay(SERVICES_CATALOG).map((svc) => ({
        svc,
        status: resolveServiceStatus(
          { level, enabledCategories, blockedServices, allowedServices, hideAppStore, allowKosherTube },
          svc.id
        ),
      })),
    [level, enabledCategories, blockedServices, allowedServices, hideAppStore, allowKosherTube]
  );

  const counts = useMemo(
    () => ({
      all: rows.length,
      blocked: rows.filter((r) => r.status.blocked).length,
      allowed: rows.filter((r) => !r.status.blocked).length,
      overrides: rows.filter((r) => r.status.overridesBaseline).length,
    }),
    [rows]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(({ svc, status }) => {
      if (filter === "blocked" && !status.blocked) return false;
      if (filter === "allowed" && status.blocked) return false;
      if (!q) return true;
      return (
        svc.nameHe.toLowerCase().includes(q) ||
        svc.nameEn.toLowerCase().includes(q) ||
        svc.id.includes(q)
      );
    });
  }, [rows, query, filter]);

  const filters: Array<{ id: FilterId; he: string; en: string; count: number }> = [
    { id: "all", he: "הכל", en: "All", count: counts.all },
    { id: "blocked", he: "חסומים", en: "Blocked", count: counts.blocked },
    { id: "allowed", he: "מותרים", en: "Allowed", count: counts.allowed },
  ];

  return (
    <div className="space-y-4">
      {/* Search + filter chips */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label={isHe ? "סינון שירותים" : "Filter services"} className="flex items-center gap-1.5">
          {filters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                style={{
                  backgroundColor: active ? "var(--fg)" : "var(--bg-subtle)",
                  color: active ? "var(--bg)" : "var(--fg-muted)",
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors"
              >
                <span>{isHe ? f.he : f.en}</span>
                <span className="tabular-nums opacity-70">{f.count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--fg-dim)", insetInlineStart: "0.8rem" }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={isHe ? "חיפוש אפליקציה או שירות" : "Search app or service"}
            placeholder={isHe ? "חיפוש: יוטיוב, נטפליקס, טיקטוק…" : "Search: YouTube, Netflix, TikTok…"}
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border)",
              color: "var(--fg)",
              paddingInlineStart: "2.1rem",
              paddingInlineEnd: "0.8rem",
            }}
            className="w-full rounded-xl border py-2 text-[13px] outline-none focus:border-[var(--brand)]"
          />
        </div>
      </div>

      {counts.overrides > 0 && (
        <p
          role="status"
          style={{ color: "var(--ok)" }}
          className="flex items-center gap-1.5 text-[12.5px] font-medium"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isHe
              ? `${counts.overrides} ${counts.overrides === 1 ? "שירות הותר" : "שירותים הותרו"} ידנית וגוברים על רמת ההגנה.`
              : `${counts.overrides} service${counts.overrides === 1 ? "" : "s"} manually allowed — overriding the protection level.`}
          </span>
        </p>
      )}

      {/* Service rows */}
      {visible.length === 0 ? (
        <p style={{ color: "var(--fg-dim)" }} className="py-6 text-center text-[13px]">
          {isHe ? "לא נמצא שירות תואם." : "No matching service."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {visible.map(({ svc, status }) => {
            const name = isHe ? svc.nameHe : svc.nameEn;
            const groupName = `svc-access-${svc.id}`;
            return (
              <li
                key={svc.id}
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: status.overridesBaseline ? "var(--ok)" : "var(--border)",
                }}
                className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    style={{ backgroundColor: "var(--bg-subtle)" }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  >
                    <ServiceBrandIcon id={svc.id} className="h-5 w-5 shrink-0" />
                  </span>
                  <div className="min-w-0">
                    <div style={{ color: "var(--fg)" }} className="truncate text-[13.5px] font-semibold">
                      {name}
                    </div>
                    {status.overridesBaseline ? (
                      <span
                        style={{ backgroundColor: "var(--brand-soft)", color: "var(--ok)" }}
                        className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      >
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        <span>{isHe ? "הותר ידנית · גובר על הקטגוריה" : "Manually allowed · beats the category"}</span>
                      </span>
                    ) : (
                      <div
                        style={{ color: status.blocked ? "var(--fg-muted)" : "var(--ok)" }}
                        className="mt-0.5 flex items-center gap-1 text-[11.5px] font-medium"
                      >
                        {status.blocked ? (
                          <ShieldBan className="h-3 w-3 shrink-0" />
                        ) : (
                          <ShieldCheck className="h-3 w-3 shrink-0" />
                        )}
                        <span className="truncate">{statusLine(status, isHe)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Two-state segmented control: crystal-clear "חסום" vs "מותר" */}
                <div
                  role="radiogroup"
                  aria-label={isHe ? `גישה ל${name}` : `Access to ${name}`}
                  style={{ backgroundColor: "var(--bg-subtle)" }}
                  className="flex shrink-0 items-center rounded-full p-0.5"
                >
                  {(
                    [
                      { blocked: true, he: "חסום", en: "Blocked" },
                      { blocked: false, he: "מותר", en: "Allowed" },
                    ] as const
                  ).map((opt) => {
                    const checked = status.blocked === opt.blocked;
                    return (
                      <label
                        key={String(opt.blocked)}
                        style={{
                          backgroundColor: checked
                            ? opt.blocked
                              ? "rgba(239, 68, 68, 0.14)"
                              : "var(--brand-soft)"
                            : "transparent",
                          color: checked ? (opt.blocked ? "#ef4444" : "var(--ok)") : "var(--fg-dim)",
                        }}
                        className="cursor-pointer rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--brand)]"
                      >
                        <input
                          type="radio"
                          name={groupName}
                          className="sr-only"
                          checked={checked}
                          onChange={() => onSetServiceBlocked(svc.id, opt.blocked)}
                        />
                        {isHe ? opt.he : opt.en}
                      </label>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
