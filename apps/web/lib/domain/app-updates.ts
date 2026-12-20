/**
 * Pure Domain Module: Client App Progressive & Mandatory Update Manifest (ADR-0019).
 *
 * Enables seamless in-app updates for Shomer+ Android clients without external paid services.
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export type ClientUpdateStatus = "up_to_date" | "optional_update" | "mandatory_update";

export interface AndroidReleaseManifest {
  latestVersionCode: number;
  minRequiredVersionCode: number;
  latestVersionName: string;
  standardApkUrl: string;
  enterpriseApkUrl: string;
  releaseNotesHe: string;
  releaseNotesEn: string;
}

export interface ClientUpdateDecision {
  status: ClientUpdateStatus;
  latestVersionCode: number;
  minRequiredVersionCode: number;
  latestVersionName: string;
  releaseNotesHe: string;
  releaseNotesEn: string;
}

export const ANDROID_RELEASE_MANIFEST: AndroidReleaseManifest = {
  latestVersionCode: 45,
  minRequiredVersionCode: 44,
  latestVersionName: "0.0.0.2",
  standardApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.2/shomer-standard.apk",
  enterpriseApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.2/shomer-release.apk",
  releaseNotesHe:
    "גרסה 0.0.0.2: מנוע NSFW Vision פעיל במכשיר (6.2ms + תמיכת TFLite), פענוח Punycode מלא, מאגרי Telemetry/NRD/Crypto, YouTube Restricted Strict/Moderate, הגנת PIN + IPv6 ב-Windows, ותיקוני יציבות מסימולציית עומס.",
  releaseNotesEn:
    "v0.0.0.2: Active on-device NSFW Vision (6.2ms + TFLite runtime), full RFC 3492 Punycode IDN guard, Native Telemetry/NRD/Crypto packs, YouTube Restricted Strict/Moderate, Windows Guardian PIN + IPv6 + TOCTOU hardening, and stress-tested stability fixes.",
};

export function evaluateClientUpdate(
  currentVersionCode: number,
  manifest: AndroidReleaseManifest = ANDROID_RELEASE_MANIFEST
): ClientUpdateDecision {
  const safeCurrent = Number.isFinite(currentVersionCode) ? Math.floor(currentVersionCode) : 0;
  let status: ClientUpdateStatus = "up_to_date";

  if (safeCurrent < manifest.minRequiredVersionCode) {
    status = "mandatory_update";
  } else if (safeCurrent < manifest.latestVersionCode) {
    status = "optional_update";
  }

  return {
    status,
    latestVersionCode: manifest.latestVersionCode,
    minRequiredVersionCode: manifest.minRequiredVersionCode,
    latestVersionName: manifest.latestVersionName,
    releaseNotesHe: manifest.releaseNotesHe,
    releaseNotesEn: manifest.releaseNotesEn,
  };
}
