"use client";

import React, { useMemo, useState } from "react";
import { Search, ShieldBan, ShieldCheck } from "lucide-react";
import { SERVICES_CATALOG, type ServiceId } from "@/lib/domain/services-catalog";
import { ServiceBrandIcon } from "@/components/svgl-icons";

interface ServicesToggleGridProps {
  isHe: boolean;
  blockedServices: string[];
  enabledCategories: string[];
  onToggleService: (serviceId: ServiceId) => void;
}

export function ServicesToggleGrid({
  isHe,
  blockedServices,
  enabledCategories,
  onToggleService,
}: ServicesToggleGridProps) {
  const [query, setQuery] = useState("");
  const blockedSet = useMemo(() => new Set(blockedServices), [blockedServices]);
  const categorySet = useMemo(
    () => new Set(enabledCategories.map((c) => c.toLowerCase())),
    [enabledCategories]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SERVICES_CATALOG;
    return SERVICES_CATALOG.filter(
      (svc) =>
        svc.nameHe.toLowerCase().includes(q) ||
        svc.nameEn.toLowerCase().includes(q) ||
        svc.id.includes(q)
    );
  }, [query]);

  const activeBlockedCount = SERVICES_CATALOG.filter(
    (s) => blockedSet.has(s.id) || categorySet.has(s.category)
  ).length;

  return (
    <section
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-card)",
      }}
      className="border p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 style={{ color: "var(--fg)" }} className="text-[14.5px] font-semibold">
            {isHe ? "חסימת אפליקציות ושירותים בלחיצה" : "One-Tap Service Blocking"}
          </h3>
          <p style={{ color: "var(--fg-muted)" }} className="mt-0.5 text-[12px]">
            {isHe
              ? `${activeBlockedCount} מתוך ${SERVICES_CATALOG.length} שירותים חסומים כעת (כולל שרתי CDN ו-API במובייל)`
              : `${activeBlockedCount} of ${SERVICES_CATALOG.length} services blocked (includes mobile APIs & CDNs)`}
          </p>
        </div>

        <div className="relative w-full sm:w-56">
          <Search
            className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{
              color: "var(--fg-dim)",
              insetInlineStart: "0.75rem",
            }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isHe ? "חיפוש שירות (למשל טיקטוק)..." : "Search service (e.g. TikTok)..."}
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border)",
              color: "var(--fg)",
              paddingInlineStart: "2rem",
              paddingInlineEnd: "0.75rem",
            }}
            className="w-full rounded-lg border py-1.5 text-[12.5px] outline-none focus:border-[var(--brand)]"
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((svc) => {
          const explicitlyBlocked = blockedSet.has(svc.id);
          const blockedByCategory = categorySet.has(svc.category);
          const isBlocked = explicitlyBlocked || blockedByCategory;

          return (
            <button
              key={svc.id}
              type="button"
              role="switch"
              aria-checked={isBlocked}
              onClick={() => onToggleService(svc.id)}
              style={{
                backgroundColor: isBlocked ? "var(--brand-soft)" : "var(--bg-subtle)",
                borderColor: isBlocked ? "var(--brand)" : "var(--border)",
              }}
              className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-start transition-colors hover:border-[var(--brand)]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ServiceBrandIcon id={svc.id} className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <div
                    style={{ color: "var(--fg)" }}
                    className="truncate text-[13px] font-semibold"
                  >
                    {isHe ? svc.nameHe : svc.nameEn}
                  </div>
                  <div
                    style={{ color: isBlocked ? "var(--brand)" : "var(--fg-dim)" }}
                    className="mt-0.5 flex items-center gap-1 text-[11px] font-medium"
                  >
                    {isBlocked ? (
                      <>
                        <ShieldBan className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {blockedByCategory && !explicitlyBlocked
                            ? isHe
                              ? "חסום בקטגוריה"
                              : "Blocked by category"
                            : isHe
                              ? "חסום"
                              : "Blocked"}
                        </span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        <span>{isHe ? "פתוח" : "Allowed"}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <span
                aria-hidden="true"
                style={{
                  backgroundColor: isBlocked ? "var(--brand)" : "var(--border)",
                }}
                className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
              >
                <span
                  style={{
                    transform: isBlocked
                      ? isHe
                        ? "translateX(-1.1rem)"
                        : "translateX(1.1rem)"
                      : isHe
                        ? "translateX(-0.15rem)"
                        : "translateX(0.15rem)",
                  }}
                  className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
