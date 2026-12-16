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
  latestVersionCode: 15,
  minRequiredVersionCode: 15,
  latestVersionName: "0.2.4",
  standardApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.1/shomer-standard.apk",
  enterpriseApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.1/shomer-release.apk",
  releaseNotesHe:
    "שיפרנו את ההגנה והיציבות במכשיר עם מודאל עדכון נקי ומסודר.",
  releaseNotesEn:
    "Improved device protection and stability with a clean forced-update modal.",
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
