import type { FilteringMode } from "@/lib/domain/filtering-mode";
import type { ProtectionProfileId } from "@/lib/domain/protection-profiles";
import type { ScheduleRule } from "@/lib/domain/schedules";

export type DevicePlatform = "ios" | "android" | "windows" | "macos" | "linux";
export type PolicyLevel = "basic" | "family" | "strict" | "kosher" | "custom";
export type LockMode = "unlocked" | "guardian_pin" | "time_delay";
export type AccountType = "personal" | "family";

export interface PublicFamily {
  id: string;
  email: string;
  name: string;
  accountType?: AccountType;
  createdAt: string;
}

export interface DevicePolicyDto {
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
  hasGuardianPin: boolean;
  enabledCategories?: string[];
  blockedServices?: string[];
  allowedServices?: string[];
  filteringMode?: FilteringMode;
  customProxyUrl?: string | null;
  customBlocklist?: string[];
  customAllowlist?: string[];
  schedules?: ScheduleRule[];
  unlockAvailableAt?: string | null;
}

export interface PublicDevice {
  id: string;
  familyId: string;
  name: string;
  platform: DevicePlatform;
  policyVersion: number;
  policy: DevicePolicyDto;
  createdAt: string;
  lastSyncedAt: string | null;
}

export interface GuardianRequestDto {
  id: string;
  familyId: string;
  deviceId: string;
  deviceName: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  createdAt: string;
  resolvedAt: string | null;
}
