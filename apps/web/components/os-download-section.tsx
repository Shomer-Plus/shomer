"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Check, Copy, Download, Laptop, Monitor, Smartphone, Terminal } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { SpotlightCard } from "./spotlight-card";

type PlatformKey = "windows" | "macos" | "linux" | "android" | "ios";

const PLATFORM_ORDER: PlatformKey[] = ["windows", "macos", "linux", "android", "ios"];
const emptySubscribe = () => () => {};

const PLATFORM_ICONS: Record<PlatformKey, React.ComponentType<{ className?: string }>> = {
  windows: Monitor,
  macos: Laptop,
  linux: Terminal,
  android: Smartphone,
  ios: Smartphone,
};

function detectPlatform(): PlatformKey {
  const ua = window.navigator.userAgent.toLowerCase();
  if (ua.includes("iphone") || ua.includes("ipad")) return "ios";
  if (ua.includes("android")) return "android";
  if (ua.includes("mac")) return "macos";
  if (ua.includes("linux")) return "linux";
  return "windows";
}

export function OsDownloadSection() {
  const { t } = useLocale();
  const detected = useSyncExternalStore<PlatformKey>(
    emptySubscribe,
    detectPlatform,
    () => "windows"
  );
  const [userSelected, setSelected] = useState<PlatformKey | null>(null);
  const selected = userSelected ?? detected;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const current = t.download.platforms[selected];

  const copyCommand = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <section id="download" className="relative py-24 sm:py-32">
      <div className="section-hairline absolute top-0 inset-x-0 h-px" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            {t.download.eyebrow}
          </p>
          <h2 className="text-chrome mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            {t.download.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            {t.download.subtitle}
          </p>
        </div>

        {/* Segmented OS Pill Bar */}
        <div className="mt-12 flex flex-wrap justify-center gap-2">
          {PLATFORM_ORDER.map((key) => {
            const Icon = PLATFORM_ICONS[key];
            const isSelected = selected === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
                  isSelected
                    ? "border-white/30 bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.16)]"
                    : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/20 hover:bg-white/[0.06]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.download.platforms[key].name}</span>
                {detected === key && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px]",
                      isSelected
                        ? "bg-black/10 text-black"
                        : "bg-emerald-500/15 text-emerald-300"
                    )}
                  >
                    {t.download.detectedBadge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <SpotlightCard className="mx-auto mt-8 max-w-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-6">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-2xl font-bold text-white">{current.name}</h3>
                <Badge variant="secondary">
                  <span dir="ltr">{current.size}</span>
                </Badge>
              </div>
              <p className="mt-2 text-sm text-zinc-400">{current.note}</p>
              <p dir="ltr" className="mt-2 font-mono text-xs text-emerald-400">
                {current.file}
              </p>
            </div>
            <a href="#simulator">
              <Button size="lg" variant="emerald">
                <Download className="h-4 w-4" />
                <span>
                  {t.download.downloadBtn} {current.name}
                </span>
              </Button>
            </a>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-zinc-400">
                {t.download.installLabel}
              </div>
              <div
                dir="ltr"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/70 px-4 py-3 text-xs text-zinc-200"
              >
                <code className="overflow-x-auto font-mono">
                  <span className="text-emerald-400">$ </span>
                  {current.installCmd}
                </code>
                <button
                  type="button"
                  onClick={() => copyCommand("install", current.installCmd)}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/[0.12] cursor-pointer"
                >
                  {copiedKey === "install" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span>{t.download.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{t.download.copy}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-zinc-400">
                {t.download.uninstallLabel}
              </div>
              <div
                dir="ltr"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs text-zinc-300"
              >
                <code className="overflow-x-auto font-mono">
                  <span className="text-orange-400">$ </span>
                  {current.uninstallCmd}
                </code>
                <button
                  type="button"
                  onClick={() => copyCommand("uninstall", current.uninstallCmd)}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/[0.12] cursor-pointer"
                >
                  {copiedKey === "uninstall" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span>{t.download.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{t.download.copy}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
