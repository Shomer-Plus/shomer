export interface EssentialApp {
  id: string;
  nameHe: string;
  nameEn: string;
  group: "comm" | "nav" | "bank" | "essential";
  iosBundleId: string;
  androidPackage: string;
  defaultBusiness: boolean;
}

export const ESSENTIAL_APPS: EssentialApp[] = [
  {
    id: "whatsapp",
    nameHe: "WhatsApp",
    nameEn: "WhatsApp",
    group: "comm",
    iosBundleId: "net.whatsapp.WhatsApp",
    androidPackage: "com.whatsapp",
    defaultBusiness: true,
  },
  {
    id: "whatsapp_biz",
    nameHe: "WhatsApp Business",
    nameEn: "WhatsApp Business",
    group: "comm",
    iosBundleId: "net.whatsapp.WhatsAppSMB",
    androidPackage: "com.whatsapp.w4b",
    defaultBusiness: false,
  },
  {
    id: "gmail",
    nameHe: "Gmail",
    nameEn: "Gmail",
    group: "comm",
    iosBundleId: "com.google.Gmail",
    androidPackage: "com.google.android.gm",
    defaultBusiness: true,
  },
  {
    id: "zoom",
    nameHe: "Zoom",
    nameEn: "Zoom",
    group: "comm",
    iosBundleId: "us.zoom.videomeetings",
    androidPackage: "us.zoom.videomeetings",
    defaultBusiness: false,
  },
  {
    id: "waze",
    nameHe: "Waze",
    nameEn: "Waze",
    group: "nav",
    iosBundleId: "com.waze.iphone",
    androidPackage: "com.waze",
    defaultBusiness: true,
  },
  {
    id: "moovit",
    nameHe: "Moovit",
    nameEn: "Moovit",
    group: "nav",
    iosBundleId: "com.tranzmate.moovit",
    androidPackage: "com.tranzmate",
    defaultBusiness: true,
  },
  {
    id: "pango",
    nameHe: "Pango (פנגו)",
    nameEn: "Pango Parking",
    group: "nav",
    iosBundleId: "com.pango.pango",
    androidPackage: "com.unicell.pangoandroid",
    defaultBusiness: false,
  },
  {
    id: "gett",
    nameHe: "Gett",
    nameEn: "Gett Taxi",
    group: "nav",
    iosBundleId: "com.gettaxi.iphone",
    androidPackage: "com.gettaxi.android",
    defaultBusiness: false,
  },
  {
    id: "bit",
    nameHe: "bit (ביט)",
    nameEn: "bit Payments",
    group: "bank",
    iosBundleId: "com.hapoalim.bit",
    androidPackage: "com.bnhp.payments.paymentsapp",
    defaultBusiness: true,
  },
  {
    id: "paybox",
    nameHe: "PayBox (פייבוקס)",
    nameEn: "PayBox",
    group: "bank",
    iosBundleId: "com.paybox.app",
    androidPackage: "com.payboxapp",
    defaultBusiness: true,
  },
  {
    id: "poalim",
    nameHe: "בנק הפועלים",
    nameEn: "Bank Hapoalim",
    group: "bank",
    iosBundleId: "il.co.bankhapoalim.Hapoalim",
    androidPackage: "com.ideomobile.hapoalim",
    defaultBusiness: true,
  },
  {
    id: "leumi",
    nameHe: "בנק לאומי",
    nameEn: "Bank Leumi",
    group: "bank",
    iosBundleId: "il.co.leumi.Leumi",
    androidPackage: "com.leumi.leumiwallet",
    defaultBusiness: false,
  },
  {
    id: "discount",
    nameHe: "בנק דיסקונט",
    nameEn: "Discount Bank",
    group: "bank",
    iosBundleId: "il.co.discountbank.Discount",
    androidPackage: "com.ideomobile.discount",
    defaultBusiness: false,
  },
  {
    id: "mizrahi",
    nameHe: "מזרחי-טפחות",
    nameEn: "Mizrahi-Tefahot",
    group: "bank",
    iosBundleId: "il.co.mizrahi-tefahot.Mizrahi",
    androidPackage: "com.mizrahi.mizrahi",
    defaultBusiness: false,
  },
  {
    id: "maccabi",
    nameHe: "מכבי / כללית",
    nameEn: "Health (Maccabi)",
    group: "essential",
    iosBundleId: "il.co.maccabi4u.Maccabi",
    androidPackage: "com.maccabi.maccabi4u",
    defaultBusiness: false,
  },
  {
    id: "safari",
    nameHe: "Safari (דפדפן מסונן)",
    nameEn: "Safari (Filtered)",
    group: "essential",
    iosBundleId: "com.apple.mobilesafari",
    androidPackage: "com.android.chrome",
    defaultBusiness: true,
  },
];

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

  const removalPasswordBlock =
    opts.lockProfileRemoval && opts.guardianPin.trim().length >= 4
      ? `    <dict>
      <key>PayloadDisplayName</key>
      <string>Shomer Guardian Lock</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.ios.removal-password</string>
      <key>PayloadType</key>
      <string>com.apple.profileRemovalPassword</string>
      <key>PayloadUUID</key>
      <string>D4E5F601-7A8B-4C9D-8E1F-2026SHOMER04</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>RemovalPassword</key>
      <string>${escapeXml(opts.guardianPin.trim())}</string>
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
      <string>7F3B5D90-6C2B-4E91-9A21-2026SHOMER01</string>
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
      <string>B2C3D4E5-F6A7-4901-BCDE-2026SHOMER02</string>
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
      <string>C3D4E5F6-A7B8-4012-CDEF-2026SHOMER03</string>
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
  <${opts.lockProfileRemoval ? "true" : "false"}/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>9A4E2F10-4D3A-4B88-8C12-2026SHOMER00</string>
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
