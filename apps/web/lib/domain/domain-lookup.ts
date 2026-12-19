/**
 * Pure Domain Module: Transparent Domain Classification Preview (Issue #191).
 *
 * Evaluates any user-entered domain against Shomer+'s real effective DNS filter
 * across Kosher Business, Family Safe, and Strict Kids tiers plus IDN Homograph
 * checks — zero network calls, zero logging, 100% deterministic.
 */

import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
} from "@/lib/domain/effective-blocklist";
import { isSuspiciousIdnHomograph } from "@/lib/domain/dns-security";

export interface TierDomainVerdict {
  tierId: "kosher" | "family" | "strict";
  labelHe: string;
  labelEn: string;
  blocked: boolean;
  reasonHe: string;
  reasonEn: string;
}

export interface DomainLookupReport {
  normalizedDomain: string;
  isValid: boolean;
  idnWarning: boolean;
  verdicts: TierDomainVerdict[];
}

const DOMAIN_PATTERN =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/;

export function normalizeLookupInput(raw: string): string {
  let cleaned = raw.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, "");
  const slashIdx = cleaned.indexOf("/");
  if (slashIdx !== -1) cleaned = cleaned.slice(0, slashIdx);
  const portIdx = cleaned.indexOf(":");
  if (portIdx !== -1) cleaned = cleaned.slice(0, portIdx);
  return cleaned.replace(/\.+$/, "");
}

export function inspectDomainAcrossTiers(rawInput: string): DomainLookupReport {
  const normalizedDomain = normalizeLookupInput(rawInput);
  if (!DOMAIN_PATTERN.test(normalizedDomain)) {
    return {
      normalizedDomain,
      isValid: false,
      idnWarning: false,
      verdicts: [],
    };
  }

  const idnWarning = isSuspiciousIdnHomograph(normalizedDomain);
  const now = new Date("2026-01-01T12:00:00Z");
  const tiers: Array<{
    tierId: "kosher" | "family" | "strict";
    level: "kosher" | "family" | "strict";
    labelHe: string;
    labelEn: string;
  }> = [
    { tierId: "kosher", level: "kosher", labelHe: "עסקי כשר", labelEn: "Kosher Business" },
    { tierId: "family", level: "family", labelHe: "משפחה מוגנת", labelEn: "Family Safe" },
    { tierId: "strict", level: "strict", labelHe: "ילדים מחמיר", labelEn: "Strict Kids" },
  ];

  const verdicts: TierDomainVerdict[] = tiers.map((t) => {
    const filter = deriveEffectiveDnsFilter(
      { level: t.level, enforceSafeSearch: true },
      now
    );
    const evalResult = evaluateDomainAgainstFilter(normalizedDomain, filter);
    const blocked = evalResult.blocked || idnWarning;
    return {
      tierId: t.tierId,
      labelHe: t.labelHe,
      labelEn: t.labelEn,
      blocked,
      reasonHe: idnWarning
        ? "נחסם: חשד להתחזות פישינג (IDN Homograph)"
        : evalResult.blocked
          ? "נחסם מקומית ב־DNS + אפליקציה (0ms)"
          : "פתוח ונגיש (עם אכיפת SafeSearch ומניעת מודעות)",
      reasonEn: idnWarning
        ? "Blocked: suspicious IDN homograph spoofing"
        : evalResult.blocked
          ? "Blocked locally via DNS + App Guard (0ms)"
          : "Allowed (with SafeSearch & ad protection active)",
    };
  });

  return {
    normalizedDomain,
    isValid: true,
    idnWarning,
    verdicts,
  };
}
