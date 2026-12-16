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
  latestVersionCode: 25,
  minRequiredVersionCode: 24,
  latestVersionName: "0.5.0",
  standardApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.1/shomer-standard.apk",
  enterpriseApkUrl:
    "https://github.com/Shomer-Plus/shomer/releases/download/v0.0.1/shomer-release.apk",
  releaseNotesHe:
    "חסימת אפליקציות ברמת מערכת (YouTube, Chrome, TikTok, AI), חסימת טאבים בגוגל (תמונות, סרטונים, חדשות, מצב AI), והרחבת חסימת וידאו ו-AI.",
  releaseNotesEn:
    "App-level blocking (YouTube, Chrome, TikTok, AI apps), Google Search Tab Guard (Images, Videos, News, AI Mode), and expanded video/AI/news coverage.",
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
