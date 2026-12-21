import type { PolicyLevel } from "./server/household-types";
import { isShomerCriticalDomain } from "@/lib/domain/emergency-allowlist";

export interface LinuxScriptOptions {
  deviceId?: string;
  deviceName?: string;
  level: PolicyLevel;
  customBlocklist?: string[];
}

const RFC_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function sanitizeDomain(raw: string): string | null {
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
  return cleaned;
}

function sanitizeComment(raw: string): string {
  return raw.replace(/[\r\n$`"\\]/g, " ").trim().slice(0, 80);
}

export function generateLinuxSetupScript(opts: LinuxScriptOptions): string {
  // Always enforce adult-safe Cloudflare Family DoT across all Linux levels (never fail open)
  const primaryDns =
    "1.1.1.3#family.cloudflare-dns.com 2606:4700:4700::1113#family.cloudflare-dns.com";
  const fallbackDns =
    "1.0.0.3#family.cloudflare-dns.com 2606:4700:4700::1003#family.cloudflare-dns.com";

  const deviceLabel = sanitizeComment(opts.deviceName || opts.deviceId || "Linux Device");
  const safeLevel = sanitizeComment(String(opts.level));

  const blocklistDomains = Array.from(
    new Set(
      (opts.customBlocklist ?? [])
        .map(sanitizeDomain)
        .filter((d): d is string => d !== null && !isShomerCriticalDomain(d))
    )
  );

  const hostsEntriesBlock =
    blocklistDomains.length > 0
      ? blocklistDomains
          .map((d) => `0.0.0.0 ${d}\n0.0.0.0 www.${d}\n:: ${d}\n:: www.${d}`)
          .join("\n")
      : "";

  const lines: string[] = [
    "#!/usr/bin/env bash",
    "# Shomer Linux DNS-over-TLS (systemd-resolved) Setup & Emergency Reset Script",
    `# Device: ${deviceLabel} | Policy Level: ${safeLevel}`,
    "# Usage:",
    "#   sudo bash shomer-linux-setup.sh           # Install & verify protection",
    "#   sudo bash shomer-linux-setup.sh --install # Install & verify protection",
    "#   sudo bash shomer-linux-setup.sh --reset   # Emergency restore default DNS",
    "set -euo pipefail",
    "",
    'CONF_DIR="/etc/systemd/resolved.conf.d"',
    'CONF_FILE="${CONF_DIR}/99-shomer.conf"',
    'HOSTS_FILE="/etc/hosts"',
    'HOSTS_BEGIN="# BEGIN SHOMER BLOCKLIST"',
    'HOSTS_END="# END SHOMER BLOCKLIST"',
    `PRIMARY_DNS="${primaryDns}"`,
    `FALLBACK_DNS="${fallbackDns}"`,
    "",
    "usage() {",
    '  printf "Usage: sudo bash %s [--install | --reset | --help]\\n" "$0"',
    "}",
    "",
    "require_root() {",
    '  if [ "$(id -u)" -ne 0 ]; then',
    '    printf "Error: please run as root (e.g. sudo bash %s %s)\\n" "$0" "${1:-}" >&2',
    "    exit 1",
    "  fi",
    "}",
    "",
    "flush_dns_caches() {",
    "  if command -v resolvectl >/dev/null 2>&1; then",
    "    resolvectl flush-caches >/dev/null 2>&1 || true",
    "  elif command -v systemd-resolve >/dev/null 2>&1; then",
    "    systemd-resolve --flush-caches >/dev/null 2>&1 || true",
    "  fi",
    "}",
    "",
    "remove_hosts_block() {",
    '  if [ -f "$HOSTS_FILE" ] && grep -Fq "$HOSTS_BEGIN" "$HOSTS_FILE" && grep -Fq "$HOSTS_END" "$HOSTS_FILE"; then',
    '    local tmp_hosts',
    '    tmp_hosts="$(mktemp)"',
    '    trap \'rm -f "$tmp_hosts"\' RETURN',
    '    awk -v start="$HOSTS_BEGIN" -v end="$HOSTS_END" \'',
    "      $0 == start { skip = 1; next }",
    "      $0 == end { skip = 0; next }",
    "      !skip { print }",
    '    \' "$HOSTS_FILE" > "$tmp_hosts"',
    '    cat "$tmp_hosts" > "$HOSTS_FILE"',
    '    rm -f "$tmp_hosts"',
    "  fi",
    "}",
    "",
    "apply_hosts_block() {",
    "  remove_hosts_block",
  ];

  if (hostsEntriesBlock.length > 0) {
    lines.push(
      '  if [ -s "$HOSTS_FILE" ] && [ -n "$(tail -c 1 "$HOSTS_FILE")" ]; then',
      "    printf '\\n' >> \"$HOSTS_FILE\"",
      "  fi",
      '  cat <<\'EOF\' >> "$HOSTS_FILE"',
      "# BEGIN SHOMER BLOCKLIST",
      hostsEntriesBlock,
      "# END SHOMER BLOCKLIST",
      "EOF"
    );
  } else {
    lines.push("  : # No custom blocklist domains configured");
  }

  lines.push(
    "}",
    "",
    "verify_dns_resolution() {",
    "  if command -v systemctl >/dev/null 2>&1 && ! systemctl is-active --quiet systemd-resolved; then",
    "    return 1",
    "  fi",
    "  if command -v resolvectl >/dev/null 2>&1; then",
    "    if resolvectl query cloudflare.com >/dev/null 2>&1; then",
    "      return 0",
    "    fi",
    "    return 1",
    "  fi",
    "  if command -v getent >/dev/null 2>&1; then",
    "    if getent ahosts cloudflare.com >/dev/null 2>&1; then",
    "      return 0",
    "    fi",
    "  fi",
    "  return 1",
    "}",
    "",
    "reset_dns() {",
    '  printf "[Shomer] Restoring default system DNS...\\n"',
    '  rm -f "$CONF_FILE"',
    "  remove_hosts_block",
    "  if command -v systemctl >/dev/null 2>&1; then",
    "    systemctl restart systemd-resolved || true",
    "  fi",
    "  flush_dns_caches",
    '  printf "[Shomer] Emergency reset complete. Default DNS restored.\\n"',
    "}",
    "",
    "install_dns() {",
    "  if ! command -v systemctl >/dev/null 2>&1; then",
    '    printf "Error: systemctl not found. systemd-resolved is required.\\n" >&2',
    "    exit 1",
    "  fi",
    '  printf "[Shomer] Configuring systemd-resolved DNS-over-TLS...\\n"',
    '  mkdir -p "$CONF_DIR"',
    '  cat <<EOF > "$CONF_FILE"',
    "[Resolve]",
    "DNS=${PRIMARY_DNS}",
    "FallbackDNS=${FALLBACK_DNS}",
    "Domains=~.",
    "DNSOverTLS=yes",
    "EOF",
    "  apply_hosts_block",
    "  if ! systemctl restart systemd-resolved; then reset_dns; exit 1; fi",
    "  flush_dns_caches",
    "",
    '  printf "[Shomer] Verifying live DNS resolution...\\n"',
    "  if ! verify_dns_resolution; then",
    '    printf "[Shomer] Live DNS verification failed! Rolling back automatically...\\n" >&2',
    "    reset_dns",
    '    printf "[Shomer] Rollback complete. System connectivity preserved.\\n" >&2',
    "    exit 1",
    "  fi",
    "",
    '  printf "[Shomer] Protection active via %s (fallback: %s).\\n" "$PRIMARY_DNS" "$FALLBACK_DNS"',
    '  printf "[Shomer] To restore default DNS at any time, run: sudo bash %s --reset\\n" "$0"',
    "}",
    "",
    'MODE="${1:---install}"',
    'case "$MODE" in',
    "  --install)",
    '    require_root "--install"',
    "    install_dns",
    "    ;;",
    "  --reset)",
    '    require_root "--reset"',
    "    reset_dns",
    "    ;;",
    "  --help|-h)",
    "    usage",
    "    ;;",
    "  *)",
    '    printf "Unknown option: %s\\n" "$MODE" >&2',
    "    usage >&2",
    "    exit 2",
    "    ;;",
    "esac",
    ""
  );

  return lines.join("\n");
}
