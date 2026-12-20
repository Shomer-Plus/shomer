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
  latestVersionCode: 46,
  minRequiredVersionCode: 45,
  latestVersionName: "0.0.0.3",
  standardApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.3/shomer-standard.apk",
  enterpriseApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.0.3/shomer-release.apk",
  releaseNotesHe:
    "גרסה 0.0.0.3: חסימת אפליקציות לפני פתיחה (YouTube, Netflix, Play Store), התרה ידנית תמיד גוברת על קטגוריות, מסך טעינה נקי ללא הבזק Setup, דשבורד מפושט ב-3 שלבים, ו-APK רזה ב-~50%.",
  releaseNotesEn:
    "v0.0.0.3: Pre-launch app blocking (YouTube, Netflix, Play Store), Allow-Always-Wins precedence, zero-flash startup loading screen, streamlined 3-step dashboard, and ~50% smaller phone APK.",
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
