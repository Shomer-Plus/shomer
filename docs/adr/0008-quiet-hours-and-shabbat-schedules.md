# ADR-0008: Quiet Hours, Study Focus & Shabbat Schedules

- **Status:** Accepted
- **Date:** 2026-12-15
- **Related Issue:** #8

## Context
Families and individual users need time-based controls (e.g., blocking social media during bedtime `22:00–07:00`, enforcing study focus `08:00–15:00`, or activating full lock during Shabbat/Chag) just like Internet Rimon's "Protected Hours" and Qustodio's schedules.

## Decision
1. **Pure Domain Module (`apps/web/lib/domain/schedules.ts`):**
   - Define `ScheduleRule` (`id`, `labelHe`, `labelEn`, `enabled`, `days` `[0..6]`, `startTime` `"HH:MM"`, `endTime` `"HH:MM"`, `mode`: `"strict_focus" | "block_social" | "full_lock"`).
   - Provide 3 ready-made presets (`bedtime`, `study_focus`, `shabbat_quiet`) so non-technical parents can activate schedules in 1 click.
   - Support overnight windows (e.g., `22:00` → `07:00`) and multi-day evaluation cleanly in `isScheduleActiveAt(rule, date)`.
2. **On-Device Offline Evaluation:**
   - Schedules are synced as part of `DevicePolicy` via `/api/sync/policy` and cached locally on-device so time transitions fire accurately even without internet connectivity.
3. **Anti-Lockout Invariant:**
   - Even during `full_lock` schedules, `SHOMER_ALWAYS_ACCESSIBLE_DOMAINS` (`shomer-plus.onrender.com`, `shomer.app`) and `ALL_ISRAELI_ESSENTIAL_DOMAINS` emergency services remain reachable.

## Consequences
- Zero additional server load or cloud cron polling required for per-device time rules.
- Full TDD coverage of overnight wrap-around, day-of-week matching, and input validation.
