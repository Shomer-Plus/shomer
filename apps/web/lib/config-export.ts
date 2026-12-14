import { ESSENTIAL_APPS, generateIosMobileConfig } from "./ios-profile-builder";

export type LevelKey = "kosher" | "family" | "focus";

export function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadShomerConfig(level: LevelKey, categories: string[]) {
  const payload = {
    level,
    enabled_categories: categories,
    enforce_safe_search: true,
    block_google_images: level === "kosher",
    block_whatsapp_channels: level === "kosher",
    lock_app_store: level === "kosher",
    block_doh_canary: true,
    listen_addr: "127.0.0.1:53",
    upstream_dns: "1.1.1.3:53",
    lock: { mode: "guardian_pin", delay_hours: 48 },
  };
  triggerFileDownload(
    `shomer-${level}-config.json`,
    JSON.stringify(payload, null, 2),
    "application/json"
  );
}

export function downloadIosProfile(level: LevelKey) {
  const defaultBusinessIds = ESSENTIAL_APPS.filter((a) => a.defaultBusiness).map((a) => a.id);
  const xml = generateIosMobileConfig({
    selectedAppIds: defaultBusinessIds,
    hideAppStore: level === "kosher",
    blockGoogleImagesAndYoutube: level === "kosher" || level === "focus",
    blockWhatsAppChannels: level === "kosher",
    lockProfileRemoval: level === "kosher",
    guardianPin: "",
  });
  triggerFileDownload(
    `shomer-${level}.mobileconfig`,
    xml,
    "application/x-apple-aspen-config"
  );
}
