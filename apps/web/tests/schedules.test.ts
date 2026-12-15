import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCHEDULE_PRESETS,
  isScheduleActiveAt,
  parseTimeToMinutes,
  validateScheduleRules,
  type ScheduleRule,
} from "../lib/domain/schedules";

describe("Quiet Hours, Study Focus & Shabbat Schedules (ADR-0008)", () => {
  it("parses valid 24-hour HH:MM strings and rejects malformed times", () => {
    expect(parseTimeToMinutes("00:00")).toBe(0);
    expect(parseTimeToMinutes("22:30")).toBe(1350);
    expect(parseTimeToMinutes("23:59")).toBe(1439);
    expect(parseTimeToMinutes("24:00")).toBeNull();
    expect(parseTimeToMinutes("8:00")).toBeNull();
    expect(parseTimeToMinutes("invalid")).toBeNull();
  });

  it("evaluates same-day study focus schedules accurately", () => {
    const study: ScheduleRule = {
      ...DEFAULT_SCHEDULE_PRESETS[1],
      enabled: true, // Sun-Thu 08:00 -> 15:00
    };
    // Monday 10:30 -> active
    expect(isScheduleActiveAt(study, new Date(2026, 11, 14, 10, 30))).toBe(true);
    // Monday 15:00 -> boundary end (inactive)
    expect(isScheduleActiveAt(study, new Date(2026, 11, 14, 15, 0))).toBe(false);
    // Saturday 10:30 -> inactive (not in Sun-Thu)
    expect(isScheduleActiveAt(study, new Date(2026, 11, 19, 10, 30))).toBe(false);
  });

  it("handles overnight wrap-around bedtime windows (22:00 -> 07:00)", () => {
    const bedtime: ScheduleRule = {
      ...DEFAULT_SCHEDULE_PRESETS[0],
      enabled: true,
      days: [0], // Sunday night into Monday morning
      startTime: "22:00",
      endTime: "07:00",
    };
    // Sunday 22:15 -> active
    expect(isScheduleActiveAt(bedtime, new Date(2026, 11, 13, 22, 15))).toBe(true);
    // Monday 06:45 -> active (morning portion of Sunday's overnight rule)
    expect(isScheduleActiveAt(bedtime, new Date(2026, 11, 14, 6, 45))).toBe(true);
    // Monday 07:00 -> inactive
    expect(isScheduleActiveAt(bedtime, new Date(2026, 11, 14, 7, 0))).toBe(false);
    // Monday 22:30 -> inactive (Monday night not enabled)
    expect(isScheduleActiveAt(bedtime, new Date(2026, 11, 14, 22, 30))).toBe(false);
  });

  it("returns false when rule is disabled", () => {
    const disabled: ScheduleRule = { ...DEFAULT_SCHEDULE_PRESETS[0], enabled: false };
    expect(isScheduleActiveAt(disabled, new Date(2026, 11, 14, 23, 0))).toBe(false);
  });

  it("validates well-formed rules and rejects invalid times, modes, or duplicate IDs", () => {
    const valid = validateScheduleRules(DEFAULT_SCHEDULE_PRESETS);
    expect(valid).toHaveLength(3);

    expect(() =>
      validateScheduleRules([{ ...DEFAULT_SCHEDULE_PRESETS[0], startTime: "99:00" }])
    ).toThrow(/Invalid HH:MM/);

    expect(() =>
      validateScheduleRules([{ ...DEFAULT_SCHEDULE_PRESETS[0], mode: "hacked" }])
    ).toThrow(/Invalid schedule mode/);

    expect(() =>
      validateScheduleRules([DEFAULT_SCHEDULE_PRESETS[0], DEFAULT_SCHEDULE_PRESETS[0]])
    ).toThrow(/unique/);
  });
});
