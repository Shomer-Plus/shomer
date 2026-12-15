import { describe, expect, it } from "vitest";
import { deriveEffectiveDnsFilter } from "../lib/domain/effective-blocklist";
import {
  DEFAULT_SCHEDULE_PRESETS,
  isScheduleActiveAt,
  validateScheduleRules,
  type ScheduleRule,
} from "../lib/domain/schedules";

/**
 * Helper to construct a local Date for a given day-of-week (0=Sun..6=Sat), hour, minute.
 * 2026-06-07 is a Sunday (getDay() === 0).
 */
function makeWeekTime(dayOfWeek: number, hour: number, minute: number): Date {
  return new Date(2026, 5, 7 + dayOfWeek, hour, minute, 0, 0);
}

describe("Exhaustive 168-Hour & 336-Half-Hour Schedule Engine Matrix (ADR-0018)", () => {
  const shabbatRule: ScheduleRule = {
    id: "shabbat_quiet",
    labelHe: "שבת",
    labelEn: "Shabbat",
    enabled: true,
    days: [5, 6],
    startTime: "17:30",
    endTime: "21:00",
    mode: "full_lock",
  };

  const overnightBedtime: ScheduleRule = {
    id: "bedtime",
    labelHe: "שעת שינה",
    labelEn: "Bedtime",
    enabled: true,
    days: [0, 1, 2, 3, 4],
    startTime: "22:00",
    endTime: "06:00",
    mode: "full_lock",
  };

  const studyFocus: ScheduleRule = {
    id: "study",
    labelHe: "שעות לימוד",
    labelEn: "Study Focus",
    enabled: true,
    days: [0, 1, 2, 3, 4],
    startTime: "08:00",
    endTime: "13:00",
    mode: "strict_focus",
  };

  it("sweeps all 336 half-hour slots of the week for continuous 27.5-hour Shabbat (Fri 17:30 -> Sat 21:00)", () => {
    let activeSlots = 0;
    for (let day = 0; day < 7; day++) {
      for (let halfHour = 0; halfHour < 48; halfHour++) {
        const hour = Math.floor(halfHour / 2);
        const minute = (halfHour % 2) * 30;
        const d = makeWeekTime(day, hour, minute);
        const mins = hour * 60 + minute;
        const expected =
          (day === 5 && mins >= 17 * 60 + 30) || (day === 6 && mins < 21 * 60);
        const actual = isScheduleActiveAt(shabbatRule, d);
        expect(actual, `day=${day} ${hour}:${minute}`).toBe(expected);
        if (actual) activeSlots++;
      }
    }
    // 6.5h on Friday (13 slots) + 21h on Saturday (42 slots) = 55 half-hour slots (27.5 hours)
    expect(activeSlots).toBe(55);
  });

  it("enforces exact minute boundaries around Shabbat start (Fri 17:29/17:30) and end (Sat 20:59/21:00)", () => {
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(5, 17, 29))).toBe(false);
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(5, 17, 30))).toBe(true);
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(5, 23, 59))).toBe(true);
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(6, 0, 0))).toBe(true);
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(6, 12, 0))).toBe(true);
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(6, 20, 59))).toBe(true);
    expect(isScheduleActiveAt(shabbatRule, makeWeekTime(6, 21, 0))).toBe(false);
  });

  it("sweeps all 168 hours of the week for overnight bedtime rollover (Sun-Thu 22:00 -> 06:00)", () => {
    let activeHours = 0;
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const d = makeWeekTime(day, hour, 0);
        const active = isScheduleActiveAt(overnightBedtime, d);
        const prevDay = (day + 6) % 7;
        const expected =
          (overnightBedtime.days.includes(day) && hour >= 22) ||
          (overnightBedtime.days.includes(prevDay) && hour < 6);
        expect(active, `day=${day} hour=${hour}`).toBe(expected);
        if (active) activeHours++;
      }
    }
    // 5 nights x 8 hours = 40 hours
    expect(activeHours).toBe(40);
  });

  it("sweeps all 168 hours of the week for daytime Study Focus (Sun-Thu 08:00 -> 13:00)", () => {
    let activeHours = 0;
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const d = makeWeekTime(day, hour, 0);
        const expected = day <= 4 && hour >= 8 && hour < 13;
        expect(isScheduleActiveAt(studyFocus, d)).toBe(expected);
        if (expected) activeHours++;
      }
    }
    expect(activeHours).toBe(25);
  });

  it("never activates disabled schedules at any hour of the week", () => {
    const disabled: ScheduleRule = { ...shabbatRule, enabled: false };
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        expect(isScheduleActiveAt(disabled, makeWeekTime(day, hour, 0))).toBe(false);
      }
    }
  });

  it("escalates deriveEffectiveDnsFilter live during block_social, strict_focus, and full_lock", () => {
    const blockSocialRule: ScheduleRule = {
      ...studyFocus,
      mode: "block_social",
    };

    const socialFilter = deriveEffectiveDnsFilter(
      { level: "basic", schedules: [blockSocialRule] },
      makeWeekTime(1, 10, 0)
    );
    expect(socialFilter.fullLockActive).toBe(false);
    expect(socialFilter.blockedDomains).toContain("tiktok.com");
    expect(socialFilter.blockedDomains).toContain("youtube.com");
    expect(socialFilter.blockedDomains).not.toContain("roblox.com");

    const focusFilter = deriveEffectiveDnsFilter(
      { level: "basic", schedules: [studyFocus] },
      makeWeekTime(1, 10, 0)
    );
    expect(focusFilter.fullLockActive).toBe(false);
    expect(focusFilter.blockedDomains).toContain("roblox.com");

    const shabbatFilter = deriveEffectiveDnsFilter(
      { level: "basic", schedules: [shabbatRule] },
      makeWeekTime(6, 11, 0)
    );
    expect(shabbatFilter.fullLockActive).toBe(true);
    expect(shabbatFilter.blockedDomains).toContain("tiktok.com");
    expect(shabbatFilter.blockedDomains).toContain("roblox.com");
    expect(shabbatFilter.blockedDomains).toContain("nordvpn.com");
    // Outside Shabbat (Sat 21:05) reverts cleanly
    const afterShabbat = deriveEffectiveDnsFilter(
      { level: "basic", schedules: [shabbatRule] },
      makeWeekTime(6, 21, 5)
    );
    expect(afterShabbat.fullLockActive).toBe(false);
    expect(afterShabbat.blockedDomains).not.toContain("tiktok.com");
  });

  it("validates all DEFAULT_SCHEDULE_PRESETS cleanly", () => {
    const validated = validateScheduleRules(DEFAULT_SCHEDULE_PRESETS);
    expect(validated.length).toBe(DEFAULT_SCHEDULE_PRESETS.length);
  });

  it("sanitizes out-of-range day indices cleanly to valid 0..6 range", () => {
    const cleaned = validateScheduleRules([{ ...studyFocus, days: [-1, 0, 7, 5, 5] }]);
    expect(cleaned[0].days).toEqual([0, 5]);
  });

  it.each([
    ["non-array", "not-an-array"],
    ["non-array days", [{ ...studyFocus, days: "mon" }]],
    ["duplicate ids", [studyFocus, { ...studyFocus }]],
    ["over 12 rules", Array.from({ length: 13 }, (_, i) => ({ ...studyFocus, id: `r_${i}` }))],
    ["bad startTime 25:00", [{ ...studyFocus, startTime: "25:00" }]],
    ["bad endTime 12:99", [{ ...studyFocus, endTime: "12:99" }]],
    ["invalid mode", [{ ...studyFocus, mode: "nuclear_lock" }]],
    ["empty id", [{ ...studyFocus, id: "" }]],
  ])("validateScheduleRules rejects malformed payload: %s", (_label, badInput) => {
    expect(() => validateScheduleRules(badInput)).toThrow();
  });
});
