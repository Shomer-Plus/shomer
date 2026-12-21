"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Globe, Search, ShieldBan, ShieldCheck } from "lucide-react";
import { COMMUNITY_BLOCKLIST_FEEDS } from "@/lib/domain/community-lists";
import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
} from "@/lib/domain/effective-blocklist";
import type { PolicyLevel } from "./types";

interface PolicyDomainSearchProps {
  isHe: boolean;
  level: PolicyLevel;
  enabledCategories: string[];
  blockedServices: string[];
  allowedServices?: string[];
  blockGoogleImages: boolean;
  allowKosherTube: boolean;
  customBlocklist: string[];
  customAllowlist: string[];
  onAllowDomain: (domain: string) => void;
  onBlockDomain: (domain: string) => void;
}

const NO_SERVICES: string[] = [];

function cleanInputDomain(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0]
    .replace(/\.+$/, "")
    .trim();
  if (!cleaned || !cleaned.includes(".") || cleaned.length > 253) return null;
  if (!/^[a-z0-9.-]+$/.test(cleaned)) return null;
  return cleaned;
}

export function PolicyDomainSearch({
  isHe,
  level,
  enabledCategories,
  blockedServices,
  allowedServices = NO_SERVICES,
  blockGoogleImages,
  allowKosherTube,
  customBlocklist,
  customAllowlist,
  onAllowDomain,
  onBlockDomain,
}: PolicyDomainSearchProps) {
  const [query, setQuery] = useState("");

  const effectiveFilter = useMemo(
    () =>
      deriveEffectiveDnsFilter({
        level,
        enabledCategories,
        blockedServices,
        allowedServices,
        blockGoogleImages,
        allowKosherTube,
        customBlocklist,
        customAllowlist,
      }),
    [
      level,
      enabledCategories,
      blockedServices,
      allowedServices,
      blockGoogleImages,
      allowKosherTube,
      customBlocklist,
      customAllowlist,
    ]
  );

  const normalizedQuery = cleanInputDomain(query);
  const decision = useMemo(
    () => (normalizedQuery ? evaluateDomainAgainstFilter(normalizedQuery, effectiveFilter) : null),
    [normalizedQuery, effectiveFilter]
  );

  return (
    <section
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-card)",
      }}
      className="border p-4 sm:p-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 style={{ color: "var(--fg)" }} className="text-[14.5px] font-semibold">
            {isHe ? "בדיקה ופתיחה / חסימה מיידית של כל אתר" : "Live Site Lookup & Instant Allow / Block"}
          </h3>
          <p style={{ color: "var(--fg-muted)" }} className="mt-0.5 text-[12px]">
            {effectiveFilter.allowlistOnly
              ? isHe
                ? "מצב כשר (Default-Deny) פעיל: כל האינטרנט חסום כברירת מחדל — חפש אתר כדי לבדוק או לפתוח אותו."
                : "Kosher Default-Deny active: all unapproved sites are blocked by default — search any domain to inspect or allow it."
              : isHe
                ? "הקלד כתובת אתר (למשל shein.com, youtube.com, bankhapoalim.co.il) לבדיקה ושינוי בלחיצה."
                : "Type any domain (e.g. shein.com, youtube.com) to inspect its live status and allow or block it."}
          </p>
        </div>
        {effectiveFilter.allowlistOnly && (
          <span
            style={{
              backgroundColor: "var(--brand-soft)",
              color: "var(--brand)",
              borderColor: "var(--brand)",
            }}
            className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{isHe ? "מצב רשימה לבנה (הכל חסום בדיפולט)" : "Default-Deny Allowlist Mode"}</span>
          </span>
        )}
      </div>

      <div className="relative mt-3" dir="ltr">
        <Search
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: "var(--fg-dim)", insetInlineStart: "0.85rem" }}
        />
        <input
          type="text"
          dir="ltr"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="shein.com, youtube.com, waze.com, ynet.co.il..."
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border)",
            color: "var(--fg)",
            paddingInlineStart: "2.4rem",
            paddingInlineEnd: "0.9rem",
          }}
          className="w-full rounded-xl border py-2.5 text-[13.5px] outline-none focus:border-[var(--brand)]"
        />
      </div>

      {normalizedQuery && decision && (
        <div
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border)",
          }}
          className="mt-3 flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2.5">
            {decision.blocked ? (
              <ShieldBan className="h-5 w-5 shrink-0 text-red-500" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: "var(--brand)" }} />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span dir="ltr" style={{ color: "var(--fg)" }} className="font-mono text-[13.5px] font-semibold">
                  {normalizedQuery}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    decision.blocked
                      ? "bg-red-500/15 text-red-500"
                      : "bg-emerald-500/15 text-emerald-500"
                  }`}
                >
                  {decision.blocked
                    ? isHe
                      ? "חסום כעת"
                      : "Currently Blocked"
                    : isHe
                      ? "פתוח כעת"
                      : "Currently Allowed"}
                </span>
              </div>
              <p style={{ color: "var(--fg-muted)" }} className="mt-0.5 text-[11.5px]">
                {decision.reason === "default_deny"
                  ? isHe
                    ? "חסום אוטומטית כי המכשיר במצב רשימה לבנה כשרה (Default-Deny)."
                    : "Automatically blocked because Kosher Default-Deny allowlist mode is active."
                  : decision.reason === "explicit_block"
                    ? isHe
                      ? "חסום לפי קטגוריה / שירות / רשימת חסימה פעילה."
                      : "Blocked by active category, service, or custom blocklist."
                    : decision.reason === "allowlist_match"
                      ? isHe
                        ? "פתוח — מותר ידנית או ברשימה הלבנה (היתר ידני גובר על כל קטגוריה)."
                        : "Open — manually allowed or on the allowlist (manual allow beats every category)."
                      : decision.reason === "critical_allow"
                        ? isHe
                          ? "כתובת חירום ושחזור של שומר+ (תמיד פתוחה)."
                          : "Shomer+ critical recovery host (always accessible)."
                        : isHe
                          ? "פתוח תחת פרופיל ההגנה הנוכחי."
                          : "Allowed under the current protection profile."}
              </p>
            </div>
          </div>

          {decision.reason !== "critical_allow" && (
            <div className="flex shrink-0 items-center gap-2">
              {decision.blocked ? (
                <button
                  type="button"
                  onClick={() => {
                    onAllowDomain(normalizedQuery);
                    setQuery("");
                  }}
                  style={{
                    backgroundColor: "var(--brand)",
                    color: "#ffffff",
                  }}
                  className="cursor-pointer rounded-lg px-3.5 py-2 text-[12.5px] font-semibold transition-opacity hover:opacity-90"
                >
                  {isHe ? "פתח אתר זה" : "Allow This Site"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onBlockDomain(normalizedQuery);
                    setQuery("");
                  }}
                  className="cursor-pointer rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-[12.5px] font-semibold text-red-500 transition-colors hover:bg-red-500/20"
                >
                  {isHe ? "חסום אתר זה" : "Block This Site"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Open-Source Community Blocklist Feeds Attribution (Zero Manual Maintenance) */}
      <details className="mt-3">
        <summary
          style={{ color: "var(--fg-dim)" }}
          className="flex cursor-pointer list-none items-center gap-1.5 text-[11.5px] font-medium select-none hover:text-[var(--fg-muted)]"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>
            {isHe
              ? `מוגן אוטומטית ע"י ${COMMUNITY_BLOCKLIST_FEEDS.length} מאגרי קוד פתוח קהילתיים (HaGeZi, OISD, Cloudflare/AdGuard Family — מעל 900,000 דומיינים)`
              : `Backed by ${COMMUNITY_BLOCKLIST_FEEDS.length} open-source community feeds (HaGeZi, OISD, Cloudflare/AdGuard Family — 900k+ domains)`}
          </span>
        </summary>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {COMMUNITY_BLOCKLIST_FEEDS.map((feed) => (
            <div
              key={feed.id}
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border)",
              }}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11.5px]"
            >
              <span style={{ color: "var(--fg)" }} className="truncate font-medium">
                {isHe ? feed.nameHe : feed.nameEn}
              </span>
              <span style={{ color: "var(--brand)" }} className="shrink-0 font-mono text-[11px] font-semibold">
                {feed.approxDomains}
              </span>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
