/**
 * Pure Domain Module: Selectable Filtering Modes (ADR-0021).
 *
 * Allows households and personal users to choose cleanly between:
 *  - `local_on_device`: 100% local DNS VPN filtering (zero traffic through Shomer+ servers, $0)
 *  - `cloud_zero_log_doh`: Encrypted RFC 8484 DoH via Shomer+ Zero-Log endpoint + RAM-only HaGeZi lists ($0)
 *  - `cloud_deep_proxy`: Optional self-hosted/managed Deep Proxy for inline image & keyword stripping
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type FilteringMode =
  | "local_on_device"
  | "cloud_zero_log_doh"
  | "cloud_deep_proxy";

export const VALID_FILTERING_MODES: readonly FilteringMode[] = [
  "local_on_device",
  "cloud_zero_log_doh",
  "cloud_deep_proxy",
] as const;

export const FILTERING_MODE_STRICTNESS: Readonly<Record<FilteringMode, number>> = {
  local_on_device: 1,
  cloud_zero_log_doh: 2,
  cloud_deep_proxy: 3,
};

export function isValidFilteringMode(value: unknown): value is FilteringMode {
  return (
    typeof value === "string" &&
    (VALID_FILTERING_MODES as readonly string[]).includes(value)
  );
}

export function isFilteringModeLoosening(
  current: FilteringMode | undefined,
  next: FilteringMode | undefined
): boolean {
  if (!next) return false;
  const curMode: FilteringMode = current ?? "local_on_device";
  return FILTERING_MODE_STRICTNESS[next] < FILTERING_MODE_STRICTNESS[curMode];
}

export interface FilteringModeOption {
  id: FilteringMode;
  titleHe: string;
  titleEn: string;
  badgeHe: string;
  badgeEn: string;
  descHe: string;
  descEn: string;
}

export const FILTERING_MODE_OPTIONS: readonly FilteringModeOption[] = [
  {
    id: "local_on_device",
    titleHe: "סינון מקומי על המכשיר",
    titleEn: "Local On-Device Filter",
    badgeHe: "ברירת מחדל · חינם",
    badgeEn: "Default · Free",
    descHe:
      "הסינון רץ 100% בתוך המכשיר ללא מעבר תעבורה בשרתים שלנו. מהיר ביותר, פרטי לחלוטין וחינמי לתמיד.",
    descEn:
      "Runs 100% on-device with zero traffic touching our servers. Fastest latency, total privacy, free forever.",
  },
  {
    id: "cloud_zero_log_doh",
    titleHe: "סינון ענן ללא לוגים (Zero-Log DoH)",
    titleEn: "Zero-Log Cloud DoH",
    badgeHe: "ללא לוגים · חינם",
    badgeEn: "Zero-Log · Free",
    descHe:
      "שאילתות DNS מוצפנות עוברות דרך שרת שומר+ עם מאגרי HaGeZi בזיכרון (RAM בלבד, 0 לוגים) וגיבוי אוטומטי למכשיר.",
    descEn:
      "Encrypted RFC 8484 DoH routed through Shomer+ with RAM-only HaGeZi community feeds, zero logging, and automatic local failover.",
  },
  {
    id: "cloud_deep_proxy",
    titleHe: "פרוקסי עמוק ללא לוגים (Self-Host)",
    titleEn: "Deep Content Proxy (Self-Host)",
    badgeHe: "קוד פתוח · Docker",
    badgeEn: "Open Source · Docker",
    descHe:
      "חיבור לשרת פרוקסי עמוק בקוד פתוח (להרצה עצמית) להסרת תמונות base64 ומילות מפתח לפני שהדף נטען.",
    descEn:
      "Connect to an open-source self-hosted deep proxy for inline base64 image stripping and keyword filtering with zero logs.",
  },
] as const;
