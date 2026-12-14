"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Check,
  Laptop,
  Lock,
  MessageCircle,
  Navigation,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";

export function BusinessPhoneScene({ isHe }: { isHe: boolean }) {
  const allowedApps = [
    { icon: MessageCircle, label: "WhatsApp", sub: isHe ? "ללא ערוצים" : "No Channels" },
    { icon: Navigation, label: "Waze", sub: isHe ? "ניווט" : "Navigation" },
    { icon: Wallet, label: isHe ? "בנקים וביט" : "Banking", sub: isHe ? "פעיל" : "Active" },
    { icon: Search, label: isHe ? "חיפוש נקי" : "Clean Search", sub: isHe ? "ללא תמונות" : "No Images" },
  ];

  const blocked = ["YouTube", "TikTok", "Instagram", isHe ? "ערוצים" : "Channels"];

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden p-6">
      <div className="t3-grid-bg pointer-events-none absolute inset-0" />

      {/* Deflected distraction chips orbiting and fading outside the phone */}
      <div className="pointer-events-none absolute inset-0 hidden sm:block">
        {blocked.map((name, i) => {
          const positions = [
            "top-8 start-8",
            "bottom-12 start-10",
            "top-10 end-8",
            "bottom-10 end-10",
          ];
          return (
            <motion.div
              key={name}
              animate={{
                y: [0, i % 2 === 0 ? -8 : 8, 0],
                opacity: [0.45, 0.75, 0.45],
              }}
              transition={{
                duration: 3.4 + i * 0.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border)",
                color: "var(--fg-dim)",
              }}
              className={`absolute ${positions[i]} flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium line-through`}
            >
              <X className="h-3 w-3 text-red-400/80" />
              <span>{name}</span>
            </motion.div>
          );
        })}
      </div>

      {/* Sleek Minimal iPhone Frame */}
      <motion.div
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
        style={{
          backgroundColor: "var(--bg-elev)",
          borderColor: "var(--border-strong)",
        }}
        className="relative z-10 w-[250px] rounded-[28px] border p-4 shadow-2xl"
      >
        {/* Dynamic Island */}
        <div
          style={{ backgroundColor: "var(--dot)" }}
          className="mx-auto mb-4 h-3.5 w-16 rounded-full"
        />

        <div className="mb-3 flex items-center justify-between text-[11px]">
          <span style={{ color: "var(--ok)" }} className="inline-flex items-center gap-1 font-medium">
            <ShieldCheck className="h-3.5 w-3.5" />
            {isHe ? "טלפון עסקי מוגן" : "Protected Phone"}
          </span>
          <Lock className="h-3 w-3" style={{ color: "var(--fg-dim)" }} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {allowedApps.map((app, idx) => {
            const Icon = app.icon;
            return (
              <motion.div
                key={app.label}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 + idx * 0.08 }}
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                }}
                className="rounded-[12px] border p-2.5"
              >
                <Icon className="h-4 w-4" style={{ color: "var(--brand)" }} />
                <div style={{ color: "var(--fg)" }} className="mt-2 text-[11.5px] font-semibold">
                  {app.label}
                </div>
                <div style={{ color: "var(--fg-dim)" }} className="text-[10px]">
                  {app.sub}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

export function FamilySyncScene({ isHe }: { isHe: boolean }) {
  const devices = [
    { icon: Smartphone, name: "iPhone", status: isHe ? "מטמון מקומי פעיל" : "Cached locally" },
    { icon: Smartphone, name: "Android", status: isHe ? "מטמון מקומי פעיל" : "Cached locally" },
    { icon: Laptop, name: "Windows / Mac", status: isHe ? "מטמון מקומי פעיל" : "Cached locally" },
  ];

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-6 overflow-hidden p-6">
      <div className="t3-grid-bg pointer-events-none absolute inset-0" />

      {/* Central Family Account Hub */}
      <motion.div
        animate={{ scale: [1, 1.03, 1] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
        style={{
          backgroundColor: "var(--bg-elev)",
          borderColor: "var(--brand)",
        }}
        className="relative z-10 flex items-center gap-3 rounded-full border px-5 py-2.5 shadow-lg"
      >
        <span
          style={{ backgroundColor: "var(--brand)" }}
          className="h-2.5 w-2.5 rounded-full animate-pulse"
        />
        <span style={{ color: "var(--fg)" }} className="text-[13px] font-semibold">
          {isHe ? "חשבון משפחתי אחד • סנכרון חוקים בלבד" : "One Family Account • Rules Sync Only"}
        </span>
      </motion.div>

      {/* Animated Sync Pulses */}
      <div className="relative z-10 flex items-center justify-center gap-16">
        {[0, 1, 2].map((i) => (
          <div key={i} className="relative h-8 w-px" style={{ backgroundColor: "var(--border-strong)" }}>
            <motion.span
              animate={{ y: [0, 28], opacity: [0, 1, 0] }}
              transition={{ duration: 1.8, delay: i * 0.45, repeat: Infinity, ease: "easeInOut" }}
              style={{ backgroundColor: "var(--brand)" }}
              className="absolute -left-[2.5px] top-0 h-1.5 w-1.5 rounded-full"
            />
          </div>
        ))}
      </div>

      {/* Connected Devices */}
      <div className="relative z-10 grid w-full max-w-md grid-cols-3 gap-2.5">
        {devices.map((d, idx) => {
          const Icon = d.icon;
          return (
            <motion.div
              key={d.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border)",
              }}
              className="rounded-[12px] border p-3 text-center"
            >
              <Icon className="mx-auto h-5 w-5" style={{ color: "var(--fg)" }} />
              <div style={{ color: "var(--fg)" }} className="mt-2 text-[12px] font-semibold">
                {d.name}
              </div>
              <div
                style={{ color: "var(--ok)" }}
                className="mt-1 inline-flex items-center gap-1 text-[10px]"
              >
                <Check className="h-3 w-3" />
                <span>{d.status}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function CleanSearchScene({ isHe }: { isHe: boolean }) {
  const rows = [
    {
      title: isHe ? "תוצאת מידע נקייה ורלוונטית" : "Clean, relevant search result",
      blocked: false,
    },
    {
      title: isHe ? "תמונות וסרטונים לא מסוננים" : "Unfiltered images & video feeds",
      blocked: true,
    },
    {
      title: isHe ? "אתר מידע ושירות מאומת" : "Verified utility & info site",
      blocked: false,
    },
    {
      title: isHe ? "אתר לא הולם / פופאפ חסום" : "Inappropriate site / popup",
      blocked: true,
    },
  ];

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden p-6">
      <div className="t3-grid-bg pointer-events-none absolute inset-0" />

      <div
        style={{
          backgroundColor: "var(--bg-elev)",
          borderColor: "var(--border-strong)",
        }}
        className="relative z-10 w-full max-w-md rounded-[14px] border p-4 shadow-xl"
      >
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
          }}
          className="mb-3 flex items-center justify-between rounded-[8px] border px-3 py-2 text-[12px]"
        >
          <div className="flex items-center gap-2" style={{ color: "var(--fg)" }}>
            <Search className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
            <span>{isHe ? "חיפוש נקי במכשיר..." : "Clean on-device search..."}</span>
          </div>
          <span style={{ color: "var(--ok)" }} className="font-mono text-[10px]">
            SafeSearch
          </span>
        </div>

        <div className="space-y-2">
          {rows.map((r, idx) => (
            <motion.div
              key={r.title}
              initial={{ opacity: 0, x: r.blocked ? -8 : 8 }}
              animate={{ opacity: r.blocked ? 0.45 : 1, x: 0 }}
              transition={{ delay: idx * 0.12 }}
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
              }}
              className="flex items-center justify-between rounded-[8px] border px-3 py-2 text-[12px]"
            >
              <span
                style={{ color: r.blocked ? "var(--fg-dim)" : "var(--fg)" }}
                className={r.blocked ? "line-through" : "font-medium"}
              >
                {r.title}
              </span>
              {r.blocked ? (
                <span className="font-mono text-[10px] text-red-400">
                  {isHe ? "נחסם מקומית" : "BLOCKED"}
                </span>
              ) : (
                <Check className="h-3.5 w-3.5" style={{ color: "var(--ok)" }} />
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
