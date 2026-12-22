import crypto from "node:crypto";
import {
  applyProtectionProfileToPatch,
  isValidProtectionProfileId,
} from "@/lib/domain/protection-profiles";
import { enforceShomerCriticalAllowlist } from "@/lib/domain/emergency-allowlist";
import {
  isFilteringModeLoosening,
  isValidFilteringMode,
} from "@/lib/domain/filtering-mode";
import { validateScheduleRules, type ScheduleMode } from "@/lib/domain/schedules";
import { isValidServiceId } from "@/lib/domain/services-catalog";
import { ESSENTIAL_APPS } from "@/lib/ios-profile-builder";
import {
  ServiceError,
  VALID_LOCK_MODES,
  VALID_POLICY_LEVELS,
  type DevicePolicy,
  type FamilyAccountRecord,
  type FamilyDevice,
  type LockMode,
  type PolicyLevel,
  type PolicyPatch,
  type PublicDevice,
  type PublicFamily,
} from "./household-types";

const MAX_SECRET_LENGTH = 128;

export function hashSecret(value: string): string {
  if (value.length > MAX_SECRET_LENGTH) {
    throw new ServiceError("Secret exceeds maximum allowed length.", "SECRET_TOO_LONG", 400);
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(value, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifySecret(value: string, stored: string): boolean {
  if (value.length > MAX_SECRET_LENGTH) return false;
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(value, salt, 32);
  const expBuf = Buffer.from(expected, "hex");
  if (actual.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(actual, expBuf);
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function randomPairingCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(4);
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SHMR-${suffix}`;
}

export function defaultPolicy(): DevicePolicy {
  return {
    level: "kosher",
    allowedAppIds: ESSENTIAL_APPS.filter((a) => a.defaultBusiness).map((a) => a.id),
    hideAppStore: true,
    blockGoogleImages: true,
    blockWhatsAppChannels: true,
    enforceSafeSearch: true,
    allowRemoteUninstall: false,
    lockMode: "unlocked",
    delayHours: 48,
    guardianPinHash: null,
    enabledCategories: ["adult", "gambling", "ads_trackers", "malware", "phishing"],
    blockedServices: [],
    allowedServices: [],
    filteringMode: "local_on_device",
    customProxyUrl: null,
    customBlocklist: [],
    customAllowlist: [],
    unlockAvailableAt: null,
  };
}

export function toPublicFamily(f: FamilyAccountRecord): PublicFamily {
  return {
    id: f.id,
    email: f.email,
    name: f.name,
    accountType: f.accountType === "personal" ? "personal" : "family",
    createdAt: f.createdAt,
  };
}

export function toPublicDevice(d: FamilyDevice): PublicDevice {
  const { guardianPinHash, ...restPolicy } = d.policy;
  return {
    id: d.id,
    familyId: d.familyId,
    name: d.name,
    platform: d.platform,
    policyVersion: d.policyVersion,
    policy: {
      ...restPolicy,
      enabledCategories: restPolicy.enabledCategories ?? [],
      blockedServices: restPolicy.blockedServices ?? [],
      allowedServices: restPolicy.allowedServices ?? [],
      filteringMode: restPolicy.filteringMode ?? "local_on_device",
      customProxyUrl: restPolicy.customProxyUrl ?? null,
      customBlocklist: restPolicy.customBlocklist ?? [],
      customAllowlist: restPolicy.customAllowlist ?? [],
      schedules: restPolicy.schedules ?? [],
      unlockAvailableAt: restPolicy.unlockAvailableAt ?? null,
      hasGuardianPin: Boolean(guardianPinHash),
    },
    createdAt: d.createdAt,
    lastSyncedAt: d.lastSyncedAt,
  };
}

export function isDemoAccountEnabled(): boolean {
  if (process.env.ENABLE_DEMO_ACCOUNT === "true") return true;
  if (process.env.ENABLE_DEMO_ACCOUNT === "false") return false;
  return process.env.NODE_ENV !== "production";
}

function validateStringArray(value: unknown, fieldName: string, maxItems = 500): string[] {
  if (!Array.isArray(value)) {
    throw new ServiceError(`${fieldName} must be an array of strings.`, "INVALID_POLICY_PATCH", 400);
  }
  if (value.length > maxItems) {
    throw new ServiceError(
      `${fieldName} cannot exceed ${maxItems} entries.`,
      "INVALID_POLICY_PATCH",
      400
    );
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.trim().length === 0 || item.length > 253) {
      throw new ServiceError(
        `${fieldName} contains an invalid entry.`,
        "INVALID_POLICY_PATCH",
        400
      );
    }
    result.push(item.trim());
  }
  return result;
}

function validateServiceIdList(value: unknown, fieldName: string): string[] {
  const rawServices = validateStringArray(value, fieldName, 64);
  const deduped: string[] = [];
  for (const svc of rawServices) {
    const normalized = svc.toLowerCase();
    if (!isValidServiceId(normalized)) {
      throw new ServiceError(
        `${fieldName} contains an unknown service id: ${svc}`,
        "INVALID_POLICY_PATCH",
        400
      );
    }
    if (!deduped.includes(normalized)) {
      deduped.push(normalized);
    }
  }
  return deduped;
}

export function validatePolicyPatch(raw: unknown): PolicyPatch {
  if (raw === null || raw === undefined || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ServiceError("Policy patch must be a JSON object.", "INVALID_POLICY_PATCH", 400);
  }

  const input = raw as Record<string, unknown>;
  const patch: PolicyPatch = {};

  if (input.level !== undefined) {
    if (typeof input.level !== "string" || !VALID_POLICY_LEVELS.has(input.level)) {
      throw new ServiceError("Invalid policy level.", "INVALID_POLICY_PATCH", 400);
    }
    patch.level = input.level as PolicyLevel;
  }

  if (input.profilePreset !== undefined) {
    if (!isValidProtectionProfileId(input.profilePreset)) {
      throw new ServiceError("Invalid protection profile preset.", "INVALID_POLICY_PATCH", 400);
    }
    patch.profilePreset = input.profilePreset;
  }

  if (input.allowKosherTube !== undefined) {
    if (typeof input.allowKosherTube !== "boolean") {
      throw new ServiceError("allowKosherTube must be a boolean.", "INVALID_POLICY_PATCH", 400);
    }
    patch.allowKosherTube = input.allowKosherTube;
  }

  if (input.lockMode !== undefined) {
    if (typeof input.lockMode !== "string" || !VALID_LOCK_MODES.has(input.lockMode)) {
      throw new ServiceError("Invalid lock mode.", "INVALID_POLICY_PATCH", 400);
    }
    patch.lockMode = input.lockMode as LockMode;
  }

  if (input.delayHours !== undefined) {
    if (
      typeof input.delayHours !== "number" ||
      !Number.isFinite(input.delayHours) ||
      input.delayHours < 1 ||
      input.delayHours > 720
    ) {
      throw new ServiceError(
        "delayHours must be a number between 1 and 720.",
        "INVALID_POLICY_PATCH",
        400
      );
    }
    patch.delayHours = Math.round(input.delayHours);
  }

  if (input.newGuardianPin !== undefined) {
    if (typeof input.newGuardianPin !== "string") {
      throw new ServiceError("newGuardianPin must be a string.", "INVALID_POLICY_PATCH", 400);
    }
    const trimmed = input.newGuardianPin.trim();
    if (trimmed.length > 0 && (trimmed.length < 4 || trimmed.length > 32)) {
      throw new ServiceError(
        "Guardian PIN must be between 4 and 32 characters.",
        "INVALID_POLICY_PATCH",
        400
      );
    }
    if (trimmed.length > 0) {
      patch.newGuardianPin = trimmed;
    }
  }

  const boolFields = [
    "hideAppStore",
    "blockGoogleImages",
    "blockWhatsAppChannels",
    "enforceSafeSearch",
    "allowRemoteUninstall",
  ] as const;

  for (const field of boolFields) {
    if (input[field] !== undefined) {
      if (typeof input[field] !== "boolean") {
        throw new ServiceError(`${field} must be a boolean.`, "INVALID_POLICY_PATCH", 400);
      }
      patch[field] = input[field] as boolean;
    }
  }

  if (input.allowedAppIds !== undefined) {
    patch.allowedAppIds = validateStringArray(input.allowedAppIds, "allowedAppIds");
  }
  if (input.enabledCategories !== undefined) {
    patch.enabledCategories = validateStringArray(input.enabledCategories, "enabledCategories");
  }
  if (input.blockedServices !== undefined) {
    patch.blockedServices = validateServiceIdList(input.blockedServices, "blockedServices");
  }
  if (input.allowedServices !== undefined) {
    patch.allowedServices = validateServiceIdList(input.allowedServices, "allowedServices");
  }
  if (input.filteringMode !== undefined) {
    if (!isValidFilteringMode(input.filteringMode)) {
      throw new ServiceError("Invalid filteringMode.", "INVALID_POLICY_PATCH", 400);
    }
    patch.filteringMode = input.filteringMode;
  }
  if (input.customProxyUrl !== undefined) {
    if (input.customProxyUrl === null || input.customProxyUrl === "") {
      patch.customProxyUrl = null;
    } else if (typeof input.customProxyUrl === "string") {
      const trimmed = input.customProxyUrl.trim();
      if (trimmed.length > 256 || !/^https:\/\/[a-z0-9.-]+(:\d{1,5})?(\/[^\s]*)?$/i.test(trimmed)) {
        throw new ServiceError(
          "customProxyUrl must be a valid HTTPS URL.",
          "INVALID_POLICY_PATCH",
          400
        );
      }
      patch.customProxyUrl = trimmed;
    } else {
      throw new ServiceError("customProxyUrl must be a string or null.", "INVALID_POLICY_PATCH", 400);
    }
  }
  if (input.customBlocklist !== undefined) {
    patch.customBlocklist = validateStringArray(input.customBlocklist, "customBlocklist");
  }
  if (input.customAllowlist !== undefined) {
    patch.customAllowlist = validateStringArray(input.customAllowlist, "customAllowlist");
  }
  if (input.schedules !== undefined) {
    try {
      patch.schedules = validateScheduleRules(input.schedules);
    } catch (err) {
      throw new ServiceError(
        err instanceof Error ? err.message : "Invalid schedules payload",
        "INVALID_SCHEDULES",
        400
      );
    }
  }

  return patch;
}

const LEVEL_STRICTNESS: Record<PolicyLevel, number> = {
  basic: 1,
  family: 2,
  custom: 2,
  strict: 3,
  kosher: 4,
};

const SCHEDULE_MODE_STRICTNESS: Record<ScheduleMode, number> = {
  block_social: 1,
  strict_focus: 2,
  full_lock: 3,
};

function parseHhMmToMinutes(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isMinuteCovered(minute: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

/** Exact set-theoretic check: returns true iff every minute covered by `cur` is also covered by `next`. */
function scheduleCoversAllMinutes(
  next: { startTime: string; endTime: string },
  cur: { startTime: string; endTime: string }
): boolean {
  const curStart = parseHhMmToMinutes(cur.startTime);
  const curEnd = parseHhMmToMinutes(cur.endTime);
  const nextStart = parseHhMmToMinutes(next.startTime);
  const nextEnd = parseHhMmToMinutes(next.endTime);
  if (nextStart === nextEnd) return false;
  for (let m = 0; m < 1440; m += 1) {
    if (isMinuteCovered(m, curStart, curEnd) && !isMinuteCovered(m, nextStart, nextEnd)) {
      return false;
    }
  }
  return true;
}

export function isPolicyLoosening(current: DevicePolicy, patch: PolicyPatch): boolean {
  if (patch.lockMode === "unlocked" && current.lockMode !== "unlocked") {
    return true;
  }
  if (
    current.lockMode === "time_delay" &&
    patch.lockMode !== undefined &&
    patch.lockMode !== current.lockMode
  ) {
    return true;
  }
  if (patch.level !== undefined && patch.level !== current.level) {
    if (patch.level === "custom") {
      // Switching to custom clears baseline level categories (e.g. family/basic -> custom)
      return true;
    }
    if (LEVEL_STRICTNESS[patch.level] < LEVEL_STRICTNESS[current.level]) {
      return true;
    }
  }
  if (patch.hideAppStore === false && current.hideAppStore) return true;
  if (patch.blockGoogleImages === false && current.blockGoogleImages) return true;
  if (patch.blockWhatsAppChannels === false && current.blockWhatsAppChannels) return true;
  if (patch.enforceSafeSearch === false && current.enforceSafeSearch) return true;
  if (patch.allowRemoteUninstall === true && !current.allowRemoteUninstall) return true;
  if (patch.allowKosherTube === true && !current.allowKosherTube) return true;
  if (isFilteringModeLoosening(current.filteringMode, patch.filteringMode)) return true;
  if (
    patch.customProxyUrl !== undefined &&
    (patch.customProxyUrl ?? null) !== (current.customProxyUrl ?? null)
  ) {
    return true;
  }
  if (patch.delayHours !== undefined && patch.delayHours < current.delayHours) return true;
  if (patch.schedules !== undefined && (current.schedules?.length ?? 0) > 0) {
    const nextById = new Map(patch.schedules.map((s) => [s.id, s]));
    for (const cur of current.schedules ?? []) {
      if (!cur.enabled) continue;
      const next = nextById.get(cur.id);
      if (!next || !next.enabled) return true;
      // Weakening mode (e.g. full_lock -> strict_focus -> block_social)
      if (SCHEDULE_MODE_STRICTNESS[next.mode] < SCHEDULE_MODE_STRICTNESS[cur.mode]) {
        return true;
      }
      // Removing any active day
      const nextDays = new Set(next.days);
      if (cur.days.some((d) => !nextDays.has(d))) {
        return true;
      }
      // Exact minute-coverage check: expanding a window (superset) is tightening;
      // narrowing, shifting, or setting startTime === endTime is loosening.
      if (!scheduleCoversAllMinutes(next, cur)) {
        return true;
      }
    }
  }

  if (patch.allowedAppIds !== undefined) {
    const currentSet = new Set(current.allowedAppIds);
    if (patch.allowedAppIds.some((id) => !currentSet.has(id))) return true;
  }
  if (patch.customAllowlist !== undefined) {
    const currentSet = new Set(current.customAllowlist ?? []);
    if (patch.customAllowlist.some((d) => !currentSet.has(d))) return true;
  }
  if (patch.enabledCategories !== undefined) {
    const nextSet = new Set(patch.enabledCategories);
    if ((current.enabledCategories ?? []).some((c) => !nextSet.has(c))) return true;
  }
  if (patch.blockedServices !== undefined) {
    const nextSet = new Set(patch.blockedServices);
    if ((current.blockedServices ?? []).some((s) => !nextSet.has(s))) return true;
  }
  if (patch.allowedServices !== undefined) {
    const currentSet = new Set(current.allowedServices ?? []);
    if (patch.allowedServices.some((s) => !currentSet.has(s))) return true;
  }
  if (patch.customBlocklist !== undefined) {
    const nextSet = new Set(patch.customBlocklist);
    if ((current.customBlocklist ?? []).some((d) => !nextSet.has(d))) return true;
  }

  return false;
}

export function assertGuardianPinIfLocked(
  policy: DevicePolicy,
  guardianPin: string | undefined,
  actionDescription: string
): void {
  if (policy.lockMode === "guardian_pin" && policy.guardianPinHash) {
    if (!guardianPin || !verifySecret(guardianPin, policy.guardianPinHash)) {
      throw new ServiceError(
        `Valid Guardian PIN is required to ${actionDescription}.`,
        "GUARDIAN_PIN_REQUIRED",
        403
      );
    }
  }
}

export interface TimeDelayCooldownResult {
  kind: "cooldown";
  unlockAvailableAt: string;
  startedNow: boolean;
  error: ServiceError;
}

export function checkTimeDelayCooldown(
  policy: DevicePolicy,
  unlockAvailableAt: string | null | undefined = policy.unlockAvailableAt,
  nowMs: number = Date.now()
): TimeDelayCooldownResult | null {
  if (policy.lockMode !== "time_delay") {
    return null;
  }
  const existingUnlock = unlockAvailableAt ?? null;
  const parsedUnlockMs = existingUnlock ? Date.parse(existingUnlock) : NaN;
  if (!existingUnlock || !Number.isFinite(parsedUnlockMs)) {
    const delayHours = Math.max(1, policy.delayHours || 24);
    const unlockAt = new Date(nowMs + delayHours * 60 * 60 * 1000).toISOString();
    return {
      kind: "cooldown",
      unlockAvailableAt: unlockAt,
      startedNow: true,
      error: new ServiceError(
        `Time-delay cooldown started. Policy changes will unlock at ${unlockAt}.`,
        "TIME_DELAY_COOLDOWN",
        403,
        { unlockAvailableAt: unlockAt }
      ),
    };
  }

  if (parsedUnlockMs > nowMs) {
    return {
      kind: "cooldown",
      unlockAvailableAt: existingUnlock,
      startedNow: false,
      error: new ServiceError(
        `Time-delay cooldown is active until ${existingUnlock}.`,
        "TIME_DELAY_COOLDOWN",
        403,
        { unlockAvailableAt: existingUnlock }
      ),
    };
  }

  return null;
}

export function assertTimeDelayElapsed(
  policy: DevicePolicy,
  unlockAvailableAt: string | null | undefined = policy.unlockAvailableAt,
  nowMs: number = Date.now()
): void {
  const cooldown = checkTimeDelayCooldown(policy, unlockAvailableAt, nowMs);
  if (cooldown) {
    throw cooldown.error;
  }
}

export type PolicyUpdateOutcome =
  | TimeDelayCooldownResult
  | {
      kind: "apply";
      nextPolicy: DevicePolicy;
      unlockAvailableAt: string | null;
    };

export function evaluatePolicyUpdate(
  current: DevicePolicy,
  rawPatch: PolicyPatch,
  guardianPin?: string,
  nowMs: number = Date.now()
): PolicyUpdateOutcome {
  const validated = validatePolicyPatch(rawPatch);

  // If a Protection Profile preset is selected (and not "custom"), expand it first so
  // Policy Lock loosening checks see the true effective change.
  const patch: PolicyPatch =
    validated.profilePreset && validated.profilePreset !== "custom"
      ? {
          ...applyProtectionProfileToPatch(validated.profilePreset, {
            allowKosherTube: validated.allowKosherTube ?? current.allowKosherTube ?? false,
          }),
          ...validated,
        }
      : validated;

  assertGuardianPinIfLocked(current, guardianPin, "modify this locked device");

  // Enforce server-side time_delay cooldown on policy loosening/unlock
  if (current.lockMode === "time_delay" && isPolicyLoosening(current, patch)) {
    const cooldown = checkTimeDelayCooldown(current, current.unlockAvailableAt, nowMs);
    if (cooldown) {
      return cooldown;
    }
    // Cooldown has expired — proceed and clear unlockAvailableAt below
  }

  const nextLockMode = patch.lockMode ?? current.lockMode;
  const nextPinHash = patch.newGuardianPin
    ? hashSecret(patch.newGuardianPin)
    : nextLockMode === "unlocked"
      ? null
      : current.guardianPinHash;

  if (nextLockMode === "guardian_pin" && !nextPinHash) {
    throw new ServiceError(
      "A Guardian PIN (4+ digits) is required to enable Guardian PIN lock.",
      "GUARDIAN_PIN_REQUIRED",
      400
    );
  }

  const nextUnlockAvailableAt =
    nextLockMode !== "time_delay" || (current.lockMode === "time_delay" && isPolicyLoosening(current, patch))
      ? null
      : (current.unlockAvailableAt ?? null);

  const rawBlocklist = patch.customBlocklist ?? current.customBlocklist ?? [];
  const rawAllowlist = patch.customAllowlist ?? current.customAllowlist ?? [];
  const safeLists = enforceShomerCriticalAllowlist(rawBlocklist, rawAllowlist);

  // Keep blockedServices / allowedServices mutually exclusive. When both are patched and overlap,
  // the explicit allow wins (Golden Rule); when only one list is patched, it evicts the other.
  let nextBlockedServices = patch.blockedServices ?? current.blockedServices ?? [];
  let nextAllowedServices = patch.allowedServices ?? current.allowedServices ?? [];
  if (patch.allowedServices !== undefined) {
    const allowSet = new Set(nextAllowedServices);
    nextBlockedServices = nextBlockedServices.filter((s) => !allowSet.has(s));
  } else if (patch.blockedServices !== undefined) {
    const blockSet = new Set(nextBlockedServices);
    nextAllowedServices = nextAllowedServices.filter((s) => !blockSet.has(s));
  }

  const nextPolicy: DevicePolicy = {
    ...current,
    level: patch.level ?? current.level,
    profilePreset: patch.profilePreset ?? current.profilePreset ?? "custom",
    allowKosherTube: patch.allowKosherTube ?? current.allowKosherTube ?? false,
    allowedAppIds: patch.allowedAppIds ?? current.allowedAppIds,
    hideAppStore: patch.hideAppStore ?? current.hideAppStore,
    blockGoogleImages: patch.blockGoogleImages ?? current.blockGoogleImages,
    blockWhatsAppChannels: patch.blockWhatsAppChannels ?? current.blockWhatsAppChannels,
    enforceSafeSearch: patch.enforceSafeSearch ?? current.enforceSafeSearch,
    allowRemoteUninstall: patch.allowRemoteUninstall ?? current.allowRemoteUninstall ?? false,
    lockMode: nextLockMode,
    delayHours: patch.delayHours ?? current.delayHours,
    guardianPinHash: nextPinHash,
    enabledCategories: patch.enabledCategories ?? current.enabledCategories ?? [],
    blockedServices: nextBlockedServices,
    allowedServices: nextAllowedServices,
    filteringMode: patch.filteringMode ?? current.filteringMode ?? "local_on_device",
    customProxyUrl:
      patch.customProxyUrl !== undefined
        ? patch.customProxyUrl
        : (current.customProxyUrl ?? null),
    customBlocklist: safeLists.customBlocklist,
    customAllowlist: rawAllowlist,
    schedules: patch.schedules ?? current.schedules ?? [],
    unlockAvailableAt: nextUnlockAvailableAt,
  };

  return {
    kind: "apply",
    nextPolicy,
    unlockAvailableAt: nextUnlockAvailableAt,
  };
}

export const FORBIDDEN_DEVICE_SELF_PATCH_FIELDS: readonly string[] = [
  "lockMode",
  "delayHours",
  "newGuardianPin",
  "allowRemoteUninstall",
  "hideAppStore",
  "schedules",
  "profilePreset",
] as const;

/**
 * Validates that a device-initiated 2-way policy update (PATCH /api/sync/policy)
 * never mutates security/lock fields and is strictly rejected when the device is locked.
 */
export function evaluateDeviceSelfPolicyPatch(
  current: DevicePolicy,
  rawInput: unknown
): DevicePolicy {
  if (rawInput === null || rawInput === undefined || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new ServiceError("Policy patch must be a JSON object.", "INVALID_POLICY_PATCH", 400);
  }
  const obj = rawInput as Record<string, unknown>;
  for (const forbidden of FORBIDDEN_DEVICE_SELF_PATCH_FIELDS) {
    if (obj[forbidden] !== undefined) {
      throw new ServiceError(
        `Field '${forbidden}' cannot be modified directly from the device.`,
        "FORBIDDEN_DEVICE_FIELD",
        403
      );
    }
  }
  if (current.lockMode !== "unlocked") {
    throw new ServiceError(
      "This device is locked. Policy changes must be made from the web dashboard.",
      "DEVICE_LOCKED",
      403
    );
  }
  const validated = validatePolicyPatch(rawInput);
  const outcome = evaluatePolicyUpdate(current, validated);
  if (outcome.kind === "cooldown") {
    throw outcome.error;
  }
  return outcome.nextPolicy;
}
