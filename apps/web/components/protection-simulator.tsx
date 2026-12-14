"use client";

import React, { useState } from "react";
import { Check, Download, ShieldAlert, ShieldCheck, Smartphone, Terminal } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { SpotlightCard } from "./spotlight-card";

type LevelKey = "basic" | "family" | "strict" | "custom";
type CategoryKey =
  | "adult"
  | "gambling"
  | "malware"
  | "violence"
  | "vpn_bypass"
  | "social"
  | "gaming"
  | "streaming";

const LEVEL_PRESETS: Record<Exclude<LevelKey, "custom">, CategoryKey[]> = {
  basic: ["adult", "gambling", "malware"],
  family: ["adult", "gambling", "malware", "violence", "vpn_bypass"],
  strict: [
    "adult",
    "gambling",
    "malware",
    "violence",
    "vpn_bypass",
    "social",
    "gaming",
    "streaming",
  ],
};

const ALL_CATEGORIES: CategoryKey[] = [
  "adult",
  "gambling",
  "malware",
  "violence",
  "vpn_bypass",
  "social",
  "gaming",
  "streaming",
];

interface SampleDomain {
  domain: string;
  category: CategoryKey | "safesearch" | "clean";
  latency: string;
}

const SAMPLE_DOMAINS: SampleDomain[] = [
  { domain: "adult-portal.example", category: "adult", latency: "0.2ms" },
  { domain: "google.com", category: "safesearch", latency: "0.3ms" },
  { domain: "online-casino.example", category: "gambling", latency: "0.2ms" },
  { domain: "free-proxy-bypass.example", category: "vpn_bypass", latency: "0.3ms" },
  { domain: "tiktok.com", category: "social", latency: "0.2ms" },
  { domain: "roblox.com", category: "gaming", latency: "0.3ms" },
  { domain: "wikipedia.org", category: "clean", latency: "11ms" },
];

function triggerFileDownload(filename: string, content: string, mime: string) {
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

function buildIosMobileConfig(level: LevelKey): string {
  const serverUrl = "https://family.cloudflare-dns.com/dns-query";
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
        <string>${serverUrl}</string>
      </dict>
      <key>PayloadDescription</key>
      <string>Shomer On-Device Encrypted Family DNS (${level})</string>
      <key>PayloadDisplayName</key>
      <string>Shomer Content Protection (${level})</string>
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
  <string>Shomer — Free Family DNS Protection</string>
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
}

export function ProtectionSimulator() {
  const { t } = useLocale();
  const [level, setLevel] = useState<LevelKey>("family");
  const [activeCategories, setActiveCategories] = useState<Set<CategoryKey>>(
    new Set(LEVEL_PRESETS.family)
  );
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  const selectLevel = (next: LevelKey) => {
    setLevel(next);
    if (next !== "custom") {
      setActiveCategories(new Set(LEVEL_PRESETS[next]));
    }
  };

  const toggleCategory = (cat: CategoryKey) => {
    setLevel("custom");
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const handleDownloadJson = () => {
    const payload = {
      level,
      enabled_categories: Array.from(activeCategories),
      enforce_safe_search: true,
      block_doh_canary: true,
      listen_addr: "127.0.0.1:53",
      upstream_dns: "1.1.1.3:53",
      custom_blocklist: [],
      custom_allowlist: [],
      lock: { mode: "unlocked" },
    };
    triggerFileDownload(
      "shomer-config.json",
      JSON.stringify(payload, null, 2),
      "application/json"
    );
    setDownloadedNotice(true);
    setTimeout(() => setDownloadedNotice(false), 2600);
  };

  const handleDownloadIos = () => {
    triggerFileDownload(
      `shomer-${level}.mobileconfig`,
      buildIosMobileConfig(level),
      "application/x-apple-aspen-config"
    );
    setDownloadedNotice(true);
    setTimeout(() => setDownloadedNotice(false), 2600);
  };

  return (
    <section id="simulator" className="relative py-24 sm:py-32">
      <div className="section-hairline absolute top-0 inset-x-0 h-px" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            {t.simulator.eyebrow}
          </p>
          <h2 className="text-chrome mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            {t.simulator.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            {t.simulator.subtitle}
          </p>
        </div>

        {/* Precision Preset Selector */}
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(["basic", "family", "strict", "custom"] as LevelKey[]).map((key) => {
            const info = t.simulator.levels[key];
            const isSelected = level === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectLevel(key)}
                className={cn(
                  "rounded-2xl border p-5 text-start transition-all duration-200 cursor-pointer",
                  isSelected
                    ? "border-emerald-500/50 bg-emerald-500/[0.11] text-white shadow-[0_0_32px_rgba(16,185,129,0.14)]"
                    : "border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:border-white/20 hover:bg-white/[0.04]"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-white">
                    {info.name}
                  </span>
                  {isSelected && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-black">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  {info.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Interactive Split Console */}
        <div className="mt-6 grid gap-5 lg:grid-cols-12">
          <SpotlightCard className="p-6 lg:col-span-7">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ALL_CATEGORIES.map((cat) => {
                const enabled = activeCategories.has(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-start text-xs font-medium transition-all cursor-pointer",
                      enabled
                        ? "border-emerald-500/35 bg-emerald-500/[0.08] text-white"
                        : "border-white/[0.07] bg-black/40 text-zinc-500 hover:border-white/15 hover:text-zinc-300"
                    )}
                  >
                    <span className="leading-snug">
                      {t.simulator.categories[cat]}
                    </span>
                    <span
                      className={cn(
                        "flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
                        enabled
                          ? "bg-emerald-500 justify-end"
                          : "bg-white/12 justify-start"
                      )}
                    >
                      <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-5">
              <Button variant="default" onClick={handleDownloadJson}>
                <Download className="h-4 w-4" />
                <span>{t.simulator.downloadConfig}</span>
              </Button>
              <Button variant="outline" onClick={handleDownloadIos}>
                <Smartphone className="h-4 w-4" />
                <span>{t.simulator.downloadIosProfile}</span>
              </Button>
              {downloadedNotice && (
                <span className="text-xs font-semibold text-emerald-400">
                  ✓ {t.simulator.configDownloaded}
                </span>
              )}
            </div>
          </SpotlightCard>

          {/* Resend-Style Live DNS Console */}
          <SpotlightCard
            glowColor="rgba(249, 115, 22, 0.1)"
            className="flex flex-col overflow-hidden lg:col-span-5"
          >
            <div
              dir="ltr"
              className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.02] px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ms-2 flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                  <Terminal className="h-3 w-3 text-emerald-400" />
                  shomer-dns.log
                </span>
              </div>
              <span className="font-mono text-[10px] text-emerald-400">
                LIVE • {level.toUpperCase()}
              </span>
            </div>

            <div className="p-5">
              <h3 className="mb-3 text-xs font-semibold text-zinc-400">
                {t.simulator.previewTitle}
              </h3>
              <div className="space-y-2">
                {SAMPLE_DOMAINS.map((item) => {
                  const isSafeSearch = item.category === "safesearch";
                  const isBlocked =
                    item.category !== "clean" &&
                    item.category !== "safesearch" &&
                    activeCategories.has(item.category);

                  return (
                    <div
                      key={item.domain}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/55 px-3.5 py-2.5"
                    >
                      <div dir="ltr" className="flex items-center gap-2 min-w-0">
                        <span className="truncate font-mono text-xs text-zinc-200">
                          {item.domain}
                        </span>
                        <span className="hidden font-mono text-[10px] text-zinc-500 sm:inline">
                          {item.latency}
                        </span>
                      </div>

                      {isBlocked ? (
                        <Badge variant="accent" className="shrink-0">
                          <ShieldAlert className="h-3 w-3" />
                          <span>{t.simulator.statusBlocked}</span>
                        </Badge>
                      ) : isSafeSearch ? (
                        <Badge variant="default" className="shrink-0">
                          <ShieldCheck className="h-3 w-3" />
                          <span>{t.simulator.statusSafeSearch}</span>
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="shrink-0">
                          <span>{t.simulator.statusAllowed}</span>
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
