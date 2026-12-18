"use client";

import React from "react";
import { Check, Shield, ShieldCheck } from "lucide-react";

const TELEMETRY_BARS = [42, 68, 54, 82, 74, 94, 66, 88, 79, 96, 72, 85] as const;

export function HeroTitaniumStage({ isHe }: { isHe: boolean }) {
  const checks = isHe
    ? ["חסימת אפליקציות", "תמונות גוגל + AI", "ערוצי וואטסאפ"]
    : ["Native App Blocking", "Google Images + AI", "WhatsApp Channels"];

  return (
    <div className="relative z-10 mx-auto max-w-[1040px] px-4 sm:px-8">
      {/* =====================================================================
          DESKTOP (md+): E4 Apple Titanium Hardware Studio
          Dark-Titanium Desktop Display + Overlapping Smartphone Frame
          ===================================================================== */}
      <div className="relative hidden md:block">
        {/* Desktop Titanium Display Frame */}
        <div
          className={`rounded-[26px] border-[3px] border-zinc-800 bg-[#0c0f13] p-2.5 shadow-[0_44px_100px_-24px_rgba(15,23,42,0.42)] dark:border-zinc-700/80 dark:shadow-[0_44px_100px_-24px_rgba(0,0,0,0.85)] ${
            isHe ? "ml-24" : "mr-24"
          }`}
        >
          <div className="overflow-hidden rounded-[18px] border border-white/10 bg-[#10141a] text-white">
            {/* App Titlebar */}
            <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.02] px-5 py-3">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#a3e635]" />
                <span className="text-[13px] font-semibold">
                  {isHe ? "שומר+ · דשבורד ניהול ביתי" : "Shomer+ · Home Control Dashboard"}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11.5px] text-zinc-400">
                <span className="text-[#34d399]">
                  {isHe ? "● כל המכשירים מסונכרנים" : "● All devices synced"}
                </span>
                <span>{isHe ? "3 מכשירים פעילים" : "3 active devices"}</span>
              </div>
            </div>

            {/* Dashboard Interior: Bar Chart + Active Policy */}
            <div className="grid grid-cols-3 gap-4 p-6">
              <div className="col-span-2 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-zinc-400">
                    {isHe ? "בקשות שסוננו מקומית השבוע" : "Requests filtered locally this week"}
                  </span>
                  <span className="font-mono text-[12px] text-[#34d399]">
                    {isHe ? "+0ms השהייה" : "+0ms latency"}
                  </span>
                </div>
                <div className="mt-2 font-mono text-[30px] font-semibold tracking-tight text-white">
                  84,210
                </div>
                {/* 12-Bar Emerald-to-Lime Telemetry Chart */}
                <div
                  className="mt-5 flex h-[96px] items-end gap-2.5"
                  role="img"
                  aria-label={isHe ? "גרף סינון שבועי מקומי" : "Weekly local filtering chart"}
                >
                  {TELEMETRY_BARS.map((heightPct, idx) => (
                    <div
                      key={idx}
                      className="flex h-full flex-1 items-end rounded-t-md bg-white/[0.06]"
                    >
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-[#a3e635]"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
                <div>
                  <div className="text-[12px] font-medium text-zinc-400">
                    {isHe ? "רמת הגנה פעילה" : "Active protection tier"}
                  </div>
                  <div className="mt-1 text-[18px] font-bold text-white">
                    {isHe ? "עסקי כשר" : "Kosher Business"}
                  </div>
                </div>
                <div className="space-y-2.5 text-[12px] text-zinc-300">
                  {checks.map((label) => (
                    <div key={label} className="flex items-center justify-between">
                      <span>{label}</span>
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#34d399]" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Overlapping Titanium Smartphone Frame */}
        <div
          className={`absolute -bottom-4 w-[248px] rounded-[36px] border-[4px] border-zinc-800 bg-[#090c10] p-2.5 text-white shadow-[0_36px_80px_-16px_rgba(0,0,0,0.65)] dark:border-zinc-700/80 ${
            isHe ? "left-0" : "right-0"
          }`}
        >
          <div className="overflow-hidden rounded-[26px] border border-white/10 bg-gradient-to-b from-[#11161d] to-[#090c10] px-5 pt-4 pb-6 text-center">
            <div className="mx-auto h-4 w-20 rounded-full bg-black" />
            <div className="mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#10b981]/15 text-[#a3e635] ring-1 ring-[#a3e635]/30">
              <ShieldCheck className="h-8 w-8" />
            </div>
            <div className="mt-4 text-[17px] font-bold">
              {isHe ? "המכשיר מוגן" : "Device Protected"}
            </div>
            <div className="mt-1 text-[12px] text-[#34d399]">
              {isHe ? "עסקי כשר · פעיל ברקע" : "Kosher Business · Active 24/7"}
            </div>
            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[11.5px] text-zinc-300">
              {isHe ? "סנכרון אוטומטי · אפס השהייה" : "Auto-sync · Zero latency"}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          MOBILE (<md): M4-C Overlapping Shield Pill + Titanium Bar Dashboard
          Cohesive miniaturized E4 composition with zero dead vertical gaps
          ===================================================================== */}
      <div className="relative pt-6 md:hidden">
        {/* Back Layer: E4 Dark-Titanium Telemetry Card */}
        <div className="rounded-[26px] border-[3px] border-zinc-800 bg-[#0d1117] p-5 pt-10 text-white shadow-[0_28px_64px_-18px_rgba(15,23,42,0.45)] dark:border-zinc-700/80">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-[11.5px] text-zinc-400">
                {isHe ? "בקשות שסוננו מקומית" : "Filtered locally"}
              </div>
              <div className="mt-0.5 font-mono text-[26px] font-semibold text-white">
                84,210
              </div>
            </div>
            <span className="rounded-full bg-[#10b981]/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#34d399]">
              {isHe ? "+0ms השהייה" : "+0ms latency"}
            </span>
          </div>

          {/* Signature E4 Emerald-to-Lime Bar Chart */}
          <div
            className="mt-5 flex h-[108px] items-end gap-1.5"
            role="img"
            aria-label={isHe ? "גרף סינון שבועי מקומי" : "Weekly local filtering chart"}
          >
            {TELEMETRY_BARS.map((heightPct, idx) => (
              <div
                key={idx}
                className="flex h-full flex-1 items-end rounded-t-md bg-white/[0.06]"
              >
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-[#a3e635]"
                  style={{ height: `${heightPct}%` }}
                />
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3.5 text-[12px] text-zinc-400">
            <span>Android · Windows · iPhone</span>
            <span className="font-semibold text-[#a3e635]">
              {isHe ? "חינם לתמיד" : "Free forever"}
            </span>
          </div>
        </div>

        {/* Overlapping Floating Titanium Shield Pill (Echoes E4 Desktop Phone Overlap) */}
        <div
          className={`absolute top-0 flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#12171f]/95 px-4 py-2.5 text-white shadow-[0_18px_40px_-8px_rgba(0,0,0,0.65)] backdrop-blur-md ${
            isHe ? "left-3" : "right-3"
          }`}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#10b981]/15 text-[#a3e635] ring-1 ring-[#a3e635]/30">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[13px] font-bold leading-tight">
              {isHe ? "המכשיר מוגן" : "Device Protected"}
            </div>
            <div className="text-[11px] text-[#34d399]">
              {isHe ? "עסקי כשר · פעיל 24/7" : "Kosher Business · 24/7"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
