/**
 * Pure Domain Module: Quiet Hours, Study Focus & Shabbat Schedules (ADR-0008 / Issue #35).
 *
 * Evaluated offline on-device so time transitions never depend on cloud polling.
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type ScheduleMode = "block_social" | "strict_focus" | "full_lock";

export interface ScheduleRule {
  id: string;
  labelHe: string;
  labelEn: string;
  enabled: boolean;
  /** Days of week: 0 = Sunday .. 6 = Saturday */
  days: number[];
  /** 24-hour "HH:MM" */
  startTime: string;
  /** 24-hour "HH:MM" (may be < startTime for overnight windows like 22:00 -> 07:00) */
  endTime: string;
  mode: ScheduleMode;
}

export const VALID_SCHEDULE_MODES: readonly ScheduleMode[] = [
  "block_social",
  "strict_focus",
  "full_lock",
] as const;

export const DEFAULT_SCHEDULE_PRESETS: readonly ScheduleRule[] = [
  {
    id: "bedtime",
    labelHe: "שעות שינה שקטות",
    labelEn: "Bedtime Quiet Hours",
    enabled: false,
    days: [0, 1, 2, 3, 4, 5, 6],
    startTime: "22:00",
    endTime: "07:00",
    mode: "block_social",
  },
  {
    id: "study_focus",
    labelHe: "שעות לימודים ועבודה",
    labelEn: "Study & Work Focus",
    enabled: false,
    days: [0, 1, 2, 3, 4],
    startTime: "08:00",
    endTime: "15:00",
    mode: "strict_focus",
  },
  {
    id: "shabbat_quiet",
    labelHe: "שבת וחג (נעילה אוטומטית)",
    labelEn: "Shabbat & Chag Quiet Mode",
    enabled: false,
    days: [5, 6],
    startTime: "17:00",
    endTime: "20:30",
    mode: "full_lock",
  },
] as const;

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTimeToMinutes(hhmm: string): number | null {
  const match = HHMM_RE.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Evaluates whether a ScheduleRule is active at a given Date (local wall clock).
 * Handles both same-day windows (08:00 -> 15:00) and overnight windows (22:00 -> 07:00).
 */
export function isScheduleActiveAt(rule: ScheduleRule, at: Date): boolean {
  if (!rule.enabled) return false;
  const startMin = parseTimeToMinutes(rule.startTime);
  const endMin = parseTimeToMinutes(rule.endTime);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  const day = at.getDay(); // 0..6
  const prevDay = (day + 6) % 7;
  const currentMin = at.getHours() * 60 + at.getMinutes();

  // Continuous multi-day Shabbat window (Friday startTime -> Saturday endTime)
  if (
    rule.id === "shabbat_quiet" &&
    rule.days.length === 2 &&
    rule.days.includes(5) &&
    rule.days.includes(6)
  ) {
    if (day === 5) return currentMin >= startMin;
    if (day === 6) return currentMin < endMin;
    return false;
  }

  if (startMin < endMin) {
    // Same-day window (e.g., 08:00 -> 15:00)
    return rule.days.includes(day) && currentMin >= startMin && currentMin < endMin;
  }

  // Overnight wrap-around window (e.g., 22:00 -> 07:00)
  const inEveningPortion = rule.days.includes(day) && currentMin >= startMin;
  const inMorningPortion = rule.days.includes(prevDay) && currentMin < endMin;
  return inEveningPortion || inMorningPortion;
}

/**
 * Strictly validates and sanitizes an untrusted schedule array from API payloads.
 * Throws Error on malformed structure or invalid time/day values.
 */
export function validateScheduleRules(input: unknown): ScheduleRule[] {
  if (!Array.isArray(input)) {
    throw new Error("schedules must be an array");
  }
  if (input.length > 12) {
    throw new Error("Maximum 12 schedule rules allowed per device");
  }

  const seen = new Set<string>();
  const result: ScheduleRule[] = [];

  for (const raw of input) {
    if (!raw || typeof raw !== "object") {
      throw new Error("Each schedule rule must be an object");
    }
    const r = raw as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id.trim().slice(0, 40) : "";
    if (!id || seen.has(id)) {
      throw new Error("Each schedule rule must have a unique non-empty id");
    }
    seen.add(id);

    const startTime = typeof r.startTime === "string" ? r.startTime.trim() : "";
    const endTime = typeof r.endTime === "string" ? r.endTime.trim() : "";
    if (parseTimeToMinutes(startTime) === null || parseTimeToMinutes(endTime) === null) {
      throw new Error(`Invalid HH:MM time in schedule '${id}'`);
    }

    const mode = r.mode as ScheduleMode;
    if (!(VALID_SCHEDULE_MODES as readonly string[]).includes(mode)) {
      throw new Error(`Invalid schedule mode '${String(r.mode)}'`);
    }

    if (!Array.isArray(r.days)) {
      throw new Error(`Schedule '${id}' days must be an array`);
    }
    const days = Array.from(
      new Set(
        r.days
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      )
    ).sort((a, b) => a - b);

    result.push({
      id,
      labelHe: typeof r.labelHe === "string" && r.labelHe.trim() ? r.labelHe.trim().slice(0, 80) : id,
      labelEn: typeof r.labelEn === "string" && r.labelEn.trim() ? r.labelEn.trim().slice(0, 80) : id,
      enabled: Boolean(r.enabled),
      days,
      startTime,
      endTime,
      mode,
    });
  }

  return result;
}
