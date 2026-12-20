import type { FilteringMode } from "@/lib/domain/filtering-mode";
import type { ProtectionProfileId } from "@/lib/domain/protection-profiles";
import type { ScheduleRule } from "@/lib/domain/schedules";

export type DevicePlatform = "ios" | "android" | "windows" | "macos" | "linux";
export type PolicyLevel = "basic" | "family" | "strict" | "kosher" | "custom";
export type LockMode = "unlocked" | "guardian_pin" | "time_delay";
export type AccountType = "personal" | "family";

export const VALID_ACCOUNT_TYPES: readonly AccountType[] = ["personal", "family"] as const;

export interface DevicePolicy {
  level: PolicyLevel;
  profilePreset?: ProtectionProfileId;
  allowKosherTube?: boolean;
  allowedAppIds: string[];
  hideAppStore: boolean;
  blockGoogleImages: boolean;
  blockWhatsAppChannels: boolean;
  enforceSafeSearch: boolean;
  allowRemoteUninstall: boolean;
  lockMode: LockMode;
  delayHours: number;
  guardianPinHash: string | null;
  enabledCategories?: string[];
  blockedServices?: string[];
  /** Services explicitly allowed by the parent — ALWAYS win over level/category blocks. */
  allowedServices?: string[];
  filteringMode?: FilteringMode;
  customProxyUrl?: string | null;
  customBlocklist?: string[];
  customAllowlist?: string[];
  schedules?: ScheduleRule[];
  unlockAvailableAt?: string | null;
}

export interface FamilyDevice {
  id: string;
  familyId: string;
  name: string;
  platform: DevicePlatform;
  deviceTokenHash: string;
  policyVersion: number;
  policy: DevicePolicy;
  createdAt: string;
  lastSyncedAt: string | null;
}

export interface PairingCodeRecord {
  code: string;
  familyId: string;
  deviceName: string;
  platform: DevicePlatform;
  targetDeviceId?: string;
  expiresAt: string;
}

export interface GuardianRequest {
  id: string;
  familyId: string;
  deviceId: string;
  deviceName: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  createdAt: string;
  resolvedAt: string | null;
}

export interface LatestRequestSummary {
  id: string;
  status: GuardianRequest["status"];
  reason: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SessionRecord {
  id: string;
  familyId: string;
  expiresAt: string;
  createdAt: string;
}

export interface FamilyAccountRecord {
  id: string;
  email: string;
  name: string;
  accountType: AccountType;
  passwordHash: string;
  createdAt: string;
}

export interface PublicFamily {
  id: string;
  email: string;
  name: string;
  accountType: AccountType;
  createdAt: string;
}

export interface PublicDevice {
  id: string;
  familyId: string;
  name: string;
  platform: DevicePlatform;
  policyVersion: number;
  policy: Omit<DevicePolicy, "guardianPinHash"> & { hasGuardianPin: boolean };
  createdAt: string;
  lastSyncedAt: string | null;
}

export interface PolicyPatch {
  level?: PolicyLevel;
  profilePreset?: ProtectionProfileId;
  allowKosherTube?: boolean;
  allowedAppIds?: string[];
  hideAppStore?: boolean;
  blockGoogleImages?: boolean;
  blockWhatsAppChannels?: boolean;
  enforceSafeSearch?: boolean;
  allowRemoteUninstall?: boolean;
  lockMode?: LockMode;
  delayHours?: number;
  newGuardianPin?: string;
  enabledCategories?: string[];
  blockedServices?: string[];
  /** Services explicitly allowed by the parent — ALWAYS win over level/category blocks. */
  allowedServices?: string[];
  filteringMode?: FilteringMode;
  customProxyUrl?: string | null;
  customBlocklist?: string[];
  customAllowlist?: string[];
  schedules?: ScheduleRule[];
}

export interface ShomerDatabase {
  families: FamilyAccountRecord[];
  sessions?: SessionRecord[];
  devices: FamilyDevice[];
  pairingCodes: PairingCodeRecord[];
  requests: GuardianRequest[];
}

export interface StorageAdapter {
  read(): Promise<ShomerDatabase>;
  write(db: ShomerDatabase): Promise<void>;
  update<T>(mutator: (db: ShomerDatabase) => Promise<T> | T): Promise<T>;
}

export const VALID_PLATFORMS: ReadonlySet<string> = new Set([
  "ios",
  "android",
  "windows",
  "macos",
  "linux",
]);

export const VALID_POLICY_LEVELS: ReadonlySet<string> = new Set([
  "basic",
  "family",
  "strict",
  "kosher",
  "custom",
]);

export const VALID_LOCK_MODES: ReadonlySet<string> = new Set([
  "unlocked",
  "guardian_pin",
  "time_delay",
]);

export class ServiceError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code: string,
    status: number = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ServiceError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
