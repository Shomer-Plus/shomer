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
  latestVersionCode: 50,
  minRequiredVersionCode: 49,
  latestVersionName: "0.0.0.7",
  // Both channels point to the full enterprise APK (shomer-release.apk) so legacy standard
  // installs automatically upgrade into full ChannelGuardService + Zero-Open App Lock.
  standardApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.7/shomer-release.apk",
  enterpriseApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.7/shomer-release.apk",
  releaseNotesHe:
    "גרסה 0.0.0.7: מסך חסימה מקצועי חדש (Swiss Monochrome ב-Theme של שומר+), כפתור בקשת פתיחה ישירות ממסך החסימה, וכפתור 1-Tap ל-Autostart במכשירי POCO/Xiaomi.",
  releaseNotesEn:
    "v0.0.0.7: New executive Swiss Monochrome block screen in Shomer+ system theme, 1-tap Request Unlock directly from block screen, and 1-tap POCO/Xiaomi Autostart helper.",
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
