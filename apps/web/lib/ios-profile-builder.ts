import { ESSENTIAL_APPS, type EssentialApp } from "./app-catalog";
export { ESSENTIAL_APPS, type EssentialApp };

const CORE_IOS_SYSTEM_BUNDLES = [
  "com.apple.Preferences",
  "com.apple.mobilephone",
  "com.apple.MobileSMS",
  "com.apple.camera",
  "com.apple.mobileslideshow",
  "com.apple.mobilecal",
  "com.apple.mobilenotes",
  "com.apple.calculator",
  "com.apple.mobiletimer",
  "com.apple.mobilemail",
];

export interface MobileProfileOptions {
  selectedAppIds: string[];
  hideAppStore: boolean;
  blockGoogleImagesAndYoutube: boolean;
  blockWhatsAppChannels: boolean;
  lockProfileRemoval: boolean;
  guardianPin: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function generateIosMobileConfig(opts: MobileProfileOptions): string {
  const selectedApps = ESSENTIAL_APPS.filter((a) => opts.selectedAppIds.includes(a.id));
  const allowSafari = opts.selectedAppIds.includes("safari");
  const allowListedBundles = Array.from(
    new Set([
      ...CORE_IOS_SYSTEM_BUNDLES,
      ...selectedApps.map((a) => a.iosBundleId),
    ])
  );

  const blacklistUrls = [
    "https://youtube.com",
    "https://m.youtube.com",
    "https://tiktok.com",
    "https://instagram.com",
    "https://reddit.com",
    "https://x.com",
    ...(opts.blockGoogleImagesAndYoutube
      ? [
          "https://images.google.com",
          "https://images.google.co.il",
          "https://encrypted-tbn0.gstatic.com",
          "https://encrypted-tbn1.gstatic.com",
          "https://encrypted-tbn2.gstatic.com",
          "https://encrypted-tbn3.gstatic.com",
        ]
      : []),
  ];

  const bundleXml = allowListedBundles
    .map((id) => `        <string>${escapeXml(id)}</string>`)
    .join("\n");

  const blacklistXml = blacklistUrls
    .map((url) => `        <string>${escapeXml(url)}</string>`)
    .join("\n");

  const trimmedPin = opts.guardianPin.trim();
  const hasRemovalPassword = opts.lockProfileRemoval && trimmedPin.length >= 4;
  const removalPasswordBlock = hasRemovalPassword
    ? `    <dict>
      <key>PayloadDisplayName</key>
      <string>Shomer Guardian Lock</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.ios.removal-password</string>
      <key>PayloadType</key>
      <string>com.apple.profileRemovalPassword</string>
      <key>PayloadUUID</key>
      <string>D4E5F601-7A8B-4C9D-8E1F-202654000004</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>RemovalPassword</key>
      <string>${escapeXml(trimmedPin)}</string>
    </dict>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>
        <key>ServerURL</key>
        <string>https://family.cloudflare-dns.com/dns-query</string>
      </dict>
      <key>PayloadDescription</key>
      <string>Shomer Encrypted On-Device Family DNS</string>
      <key>PayloadDisplayName</key>
      <string>Shomer DNS Shield</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.ios.dns</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>7F3B5D90-6C2B-4E91-9A21-202654000001</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
    <dict>
      <key>PayloadDisplayName</key>
      <string>Shomer App Whitelist &amp; Store Lock</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.ios.restrictions</string>
      <key>PayloadType</key>
      <string>com.apple.applicationaccess</string>
      <key>PayloadUUID</key>
      <string>B2C3D4E5-F6A7-4901-BCDE-202654000002</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>allowAppInstallation</key>
      <${opts.hideAppStore ? "false" : "true"}/>
      <key>allowUIAppInstallation</key>
      <${opts.hideAppStore ? "false" : "true"}/>
      <key>allowSafari</key>
      <${allowSafari ? "true" : "false"}/>
      <key>allowListedAppBundleIDs</key>
      <array>
${bundleXml}
      </array>
    </dict>
    <dict>
      <key>PayloadDisplayName</key>
      <string>Shomer Web Content Filter</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.ios.webfilter</string>
      <key>PayloadType</key>
      <string>com.apple.WebContentFilter</string>
      <key>PayloadUUID</key>
      <string>C3D4E5F6-A7B8-4012-ADEF-202654000003</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>FilterType</key>
      <string>BuiltIn</string>
      <key>AutoFilterEnabled</key>
      <true/>
      <key>BlackList</key>
      <array>
${blacklistXml}
      </array>
    </dict>
${removalPasswordBlock}
  </array>
  <key>PayloadDescription</key>
  <string>Shomer Free Business &amp; Kosher Protection Profile (No App Store required)</string>
  <key>PayloadDisplayName</key>
  <string>Shomer — iPhone Protection</string>
  <key>PayloadIdentifier</key>
  <string>org.shomer.ios.profile</string>
  <key>PayloadOrganization</key>
  <string>Shomer Community</string>
  <key>PayloadRemovalDisallowed</key>
  <${hasRemovalPassword ? "true" : "false"}/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>9A4E2F10-4D3A-4B88-8C12-202654000000</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;
}

export function generateAndroidPolicyJson(opts: MobileProfileOptions): string {
  const selectedApps = ESSENTIAL_APPS.filter((a) => opts.selectedAppIds.includes(a.id));
  const payload = {
    schema: "shomer.android.policy.v1",
    mode: "device_owner_kosher",
    lock_play_store: opts.hideAppStore,
    block_uninstall: opts.lockProfileRemoval,
    block_whatsapp_channels: opts.blockWhatsAppChannels,
    block_google_images_and_youtube: opts.blockGoogleImagesAndYoutube,
    enforce_safe_search: true,
    allowed_packages: selectedApps.map((a) => a.androidPackage),
    guardian_pin_configured: opts.guardianPin.trim().length >= 4,
  };
  return JSON.stringify(payload, null, 2);
}
