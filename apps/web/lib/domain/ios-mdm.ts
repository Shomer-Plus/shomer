/**
 * Pure Domain Module: iOS Supervised Mode Disclosure & Apple MDM Command Builders
 * (Slice 5 / Issue #7 / ADR-0003).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export const IOS_WHATSAPP_SANDBOX_DISCLOSURE = {
  canHideWhatsAppChannelsTab: false,
  canHideAppStoreAndSafari: true,
  canEnforceAppAllowlist: true,
  canBlockGoogleImagesAndSocialWeb: true,
  he: "שקיפות מלאה לבעלי אייפון: במצב Supervised, שומר+ נועל את ה-App Store, Safari, טיקטוק, אינסטגרם, יוטיוב ותמונות גוגל ואוכף רשימת אפליקציות מאושרות. עם זאת, מגבלת האבטחה (Sandbox) של אפל אינה מאפשרת לאף אפליקציה חיצונית להעלים את טאב הערוצים בתוך וואטסאפ.",
  en: "Full iOS transparency: in Supervised Mode, Shomer+ locks down the App Store, Safari, TikTok, Instagram, YouTube, and Google Images and enforces a strict app allowlist. However, Apple's iOS sandbox prevents any third-party MDM from hiding the internal Channels tab inside WhatsApp.",
} as const;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function utf8ToBase64(input: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(input, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Generates an Apple MDM `InstallProfile` command plist wrapping a `.mobileconfig` XML payload.
 * Ready to be enqueued directly to NanoMDM (`PUT /v1/enqueue/{udid}`).
 */
export function buildInstallProfileMdmCommand(
  mobileconfigXml: string,
  commandUuid: string
): string {
  const b64Payload = utf8ToBase64(mobileconfigXml);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CommandUUID</key>
  <string>${escapeXml(commandUuid)}</string>
  <key>Command</key>
  <dict>
    <key>RequestType</key>
    <string>InstallProfile</string>
    <key>Payload</key>
    <data>${b64Payload}</data>
  </dict>
</dict>
</plist>
`;
}
