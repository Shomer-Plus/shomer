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
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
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
      <string>Shomer On-Device Encrypted DNS (${level})</string>
      <key>PayloadDisplayName</key>
      <string>Shomer Protection (${level})</string>
      <key>PayloadIdentifier</key>
      <string>org.shomer.dns.${level}</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>7F3B5D90-6C2B-4E91-9A21-2026SHOMER01</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>Shomer — Free On-Device DNS</string>
  <key>PayloadIdentifier</key>
  <string>org.shomer.profile.${level}</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>9A4E2F10-4D3A-4B88-8C12-2026SHOMER02</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;
  triggerFileDownload(
    `shomer-${level}.mobileconfig`,
    xml,
    "application/x-apple-aspen-config"
  );
}
