import type { PolicyLevel } from "./server/household-types";
import { SHOMER_ALWAYS_ACCESSIBLE_DOMAINS } from "@/lib/domain/emergency-allowlist";

export interface MacOsProfileOptions {
  deviceId?: string;
  deviceName?: string;
  level: PolicyLevel;
  blockGoogleImages: boolean;
  customBlocklist?: string[];
  customAllowlist?: string[];
  lockProfileRemoval?: boolean;
  guardianPin?: string;
  dohToken?: string;
  dohServerUrl?: string;
  dohOrigin?: string;
  supervisedMode?: boolean;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic, valid RFC 4122 v4 hex UUID from a seed string.
 * Pure JS so it works identically in both Node.js API routes and browser bundles.
 */
export function deterministicUuid(seed: string): string {
  const bytes = new Uint8Array(16);
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  for (let lane = 0; lane < 4; lane += 1) {
    const h = fnv1a32(`${lane}:${seed}`, seeds[lane]);
    bytes[lane * 4] = (h >>> 24) & 0xff;
    bytes[lane * 4 + 1] = (h >>> 16) & 0xff;
    bytes[lane * 4 + 2] = (h >>> 8) & 0xff;
    bytes[lane * 4 + 3] = h & 0xff;
  }

  // RFC 4122 version 4 & variant 10xx
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    ""
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`.toUpperCase();
}

const RFC_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function normalizeUrlEntry(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0]
    .trim();
  if (!cleaned || cleaned.length > 253 || !RFC_HOSTNAME_RE.test(cleaned)) {
    return null;
  }
  return `https://${cleaned}`;
}

export function slugifyDeviceName(
  deviceName: string | undefined,
  fallbackId: string
): string {
  const base = (deviceName ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  if (base.length > 0) return base;
  const idSlug = fallbackId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return idSlug || "device";
}

const GOOGLE_IMAGES_URLS = [
  "https://images.google.com",
  "https://images.google.co.il",
  "https://encrypted-tbn0.gstatic.com",
  "https://encrypted-tbn1.gstatic.com",
  "https://encrypted-tbn2.gstatic.com",
  "https://encrypted-tbn3.gstatic.com",
];

const STRICT_DISTRACTION_URLS = [
  "https://tiktok.com",
  "https://instagram.com",
  "https://reddit.com",
  "https://x.com",
];

const KOSHER_EXTRA_URLS = [
  "https://youtube.com",
  "https://m.youtube.com",
  ...STRICT_DISTRACTION_URLS,
];

const DEFAULT_SHOMER_DOH_ORIGIN = "https://shomer-plus.onrender.com";

function resolveMacOsDohServerUrl(
  opts: MacOsProfileOptions,
  isBasic: boolean
): { serverUrl: string; isCustomDoh: boolean } {
  const explicit = opts.dohServerUrl?.trim();
  if (explicit && explicit.startsWith("https://")) {
    return { serverUrl: explicit, isCustomDoh: true };
  }
  const token = opts.dohToken?.trim();
  if (token) {
    const rawOrigin =
      opts.dohOrigin?.trim() ||
      (typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_APP_URL?.trim() : undefined) ||
      "";
    const origin = rawOrigin.startsWith("https://")
      ? rawOrigin.replace(/\/+$/, "")
      : DEFAULT_SHOMER_DOH_ORIGIN;
    return {
      serverUrl: `${origin}/api/doh/${encodeURIComponent(token)}`,
      isCustomDoh: true,
    };
  }
  return {
    serverUrl: isBasic
      ? "https://security.cloudflare-dns.com/dns-query"
      : "https://family.cloudflare-dns.com/dns-query",
    isCustomDoh: false,
  };
}

export function generateMacOsMobileConfig(opts: MacOsProfileOptions): string {
  const seedBase = opts.deviceId?.trim() || opts.deviceName?.trim() || opts.level;
  const profileUuid = deterministicUuid(`shomer:macos:profile:${seedBase}`);
  const dnsUuid = deterministicUuid(`shomer:macos:dns:${seedBase}`);
  const webFilterUuid = deterministicUuid(`shomer:macos:webfilter:${seedBase}`);
  const removalUuid = deterministicUuid(`shomer:macos:removal:${seedBase}`);

  const isBasic = opts.level === "basic";
  const { serverUrl: dohServerUrl, isCustomDoh } = resolveMacOsDohServerUrl(
    opts,
    isBasic
  );
  const serverAddresses = isBasic
    ? ["1.1.1.2", "1.0.0.2"]
    : ["1.1.1.3", "1.0.0.3"];

  const baseBlockedUrls: string[] = [];
  if (opts.level === "kosher") {
    baseBlockedUrls.push(...KOSHER_EXTRA_URLS);
  } else if (opts.level === "strict") {
    baseBlockedUrls.push(...STRICT_DISTRACTION_URLS);
  }
  if (opts.blockGoogleImages) {
    baseBlockedUrls.push(...GOOGLE_IMAGES_URLS);
  }

  const customBlockedUrls = (opts.customBlocklist ?? [])
    .map(normalizeUrlEntry)
    .filter((u): u is string => u !== null);

  const allowlistUrls = Array.from(
    new Set(
      [...(opts.customAllowlist ?? []), ...SHOMER_ALWAYS_ACCESSIBLE_DOMAINS]
        .map(normalizeUrlEntry)
        .filter((u): u is string => u !== null)
    )
  );
  const allowlistSet = new Set(allowlistUrls);

  const denyListUrls = Array.from(
    new Set([...baseBlockedUrls, ...customBlockedUrls])
  ).filter((u) => !allowlistSet.has(u));

  const denyListXml =
    denyListUrls.length > 0
      ? `      <key>DenyListURLs</key>
      <array>
${denyListUrls.map((url) => `        <string>${escapeXml(url)}</string>`).join("\n")}
      </array>`
      : "";

  const allowlistXml =
    allowlistUrls.length > 0
      ? `      <key>PermittedURLs</key>
      <array>
${allowlistUrls.map((url) => `        <string>${escapeXml(url)}</string>`).join("\n")}
      </array>`
      : "";

  const webFilterExtraBlocks = [denyListXml, allowlistXml]
    .filter(Boolean)
    .join("\n");

  const trimmedPin = (opts.guardianPin ?? "").trim();
  const hasRemovalPassword =
    (opts.lockProfileRemoval ?? true) && trimmedPin.length >= 4;
  const prohibitDisablement = Boolean(opts.supervisedMode || hasRemovalPassword);
  const prohibitDisablementXml = prohibitDisablement
    ? "\n        <key>ProhibitDisablement</key>\n        <true/>"
    : "";

  const removalPasswordBlock = hasRemovalPassword
    ? `
    <dict>
      <key>PayloadDisplayName</key>
      <string>Shomer Guardian Lock</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.macos.removal-password</string>
      <key>PayloadType</key>
      <string>com.apple.profileRemovalPassword</string>
      <key>PayloadUUID</key>
      <string>${removalUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>RemovalPassword</key>
      <string>${escapeXml(trimmedPin)}</string>
    </dict>`
    : "";

  const displayName = opts.deviceName?.trim()
    ? `Shomer — ${opts.deviceName.trim()} (macOS)`
    : "Shomer — macOS Protection";

  const serverAddressesBlock = isCustomDoh
    ? ""
    : `\n        <key>ServerAddresses</key>\n        <array>\n${serverAddresses
        .map((ip) => `          <string>${ip}</string>`)
        .join("\n")}\n        </array>`;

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
        <string>HTTPS</string>${serverAddressesBlock}
        <key>ServerURL</key>
        <string>${escapeXml(dohServerUrl)}</string>
      </dict>${prohibitDisablementXml}
      <key>PayloadDescription</key>
      <string>Shomer Encrypted DNS-over-HTTPS Protection for macOS</string>
      <key>PayloadDisplayName</key>
      <string>Shomer DNS Shield</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.macos.dns</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${dnsUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>${
      opts.supervisedMode === false
        ? ""
        : `
    <dict>
      <key>PayloadDisplayName</key>
      <string>Shomer Web Content Filter</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.macos.webfilter</string>
      <key>PayloadType</key>
      <string>com.apple.webcontent-filter</string>
      <key>PayloadUUID</key>
      <string>${webFilterUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>FilterType</key>
      <string>BuiltIn</string>
      <key>AutoFilterEnabled</key>
      <true/>${webFilterExtraBlocks ? `\n${webFilterExtraBlocks}` : ""}
    </dict>`
    }${removalPasswordBlock}
  </array>
  <key>PayloadDescription</key>
  <string>Shomer Encrypted DNS &amp; Web Content Protection Profile for macOS</string>
  <key>PayloadDisplayName</key>
  <string>${escapeXml(displayName)}</string>
  <key>PayloadIdentifier</key>
  <string>org.shomer.macos.profile</string>
  <key>PayloadOrganization</key>
  <string>Shomer Community</string>
  <key>PayloadRemovalDisallowed</key>
  <${hasRemovalPassword || Boolean(opts.supervisedMode) ? "true" : "false"}/>
  <key>PayloadScope</key>
  <string>System</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}
