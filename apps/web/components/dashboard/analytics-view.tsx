"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, BarChart3, Lock, ShieldCheck } from "lucide-react";

interface AnalyticsViewProps {
  isHe: boolean;
  isDemo?: boolean;
  deviceName: string;
  policyLevel: string;
}

interface DailyPoint {
  day: string;
  blocked: number;
  clean: number;
}

interface CategoryPoint {
  name: string;
  count: number;
  color: string;
}

export function AnalyticsView({
  isHe,
  isDemo = false,
  deviceName,
  policyLevel,
}: AnalyticsViewProps) {
  const [range, setRange] = useState<"7d" | "30d">("7d");

  const dailyData: DailyPoint[] = useMemo(() => {
    const multiplier = range === "30d" ? 4 : 1;
    const base =
      policyLevel === "kosher" || policyLevel === "strict"
        ? [42, 58, 37, 64, 51, 29, 14]
        : [18, 26, 21, 31, 24, 15, 9];
    const labelsHe = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
    const labelsEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const labels = isHe ? labelsHe : labelsEn;

    return labels.map((day, idx) => ({
      day,
      blocked: base[idx] * multiplier,
      clean: (base[idx] * 14 + 320) * multiplier,
    }));
  }, [isHe, policyLevel, range]);

  const categoryData: CategoryPoint[] = useMemo(() => {
    const multiplier = range === "30d" ? 4 : 1;
    const isStrict = policyLevel === "kosher" || policyLevel === "strict";
    return [
      {
        name: isHe ? "רשתות וטיקטוק" : "Social & TikTok",
        count: (isStrict ? 118 : 14) * multiplier,
        color: "#10b981",
      },
      {
        name: isHe ? "וידאו ויוטיוב" : "Video & YouTube",
        count: (isStrict ? 84 : 12) * multiplier,
        color: "#34d399",
      },
      {
        name: isHe ? "תכנים למבוגרים" : "Adult Content",
        count: 46 * multiplier,
        color: "#059669",
      },
      {
        name: isHe ? "עקיפות DoH / VPN" : "DoH / VPN Bypass",
        count: (isStrict ? 27 : 19) * multiplier,
        color: "#6ee7b7",
      },
      {
        name: isHe ? "נוזקות ופישינג" : "Malware & Phishing",
        count: 20 * multiplier,
        color: "#a7f3d0",
      },
    ];
  }, [isHe, policyLevel, range]);

  const totalBlocked = useMemo(
    () => dailyData.reduce((acc, item) => acc + item.blocked, 0),
    [dailyData]
  );

  return (
    <div className="space-y-6">
      {/* Header + Range Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            style={{ color: "var(--fg)" }}
            className="flex items-center gap-2 text-[17px] font-semibold tracking-tight"
          >
            <BarChart3 className="h-4.5 w-4.5" style={{ color: "var(--brand)" }} />
            <span>
              {isHe ? `סטטיסטיקת הגנה · ${deviceName}` : `Protection Analytics · ${deviceName}`}
            </span>
          </h2>
          <p style={{ color: "var(--fg-dim)" }} className="mt-0.5 text-[12.5px]">
            {isHe
              ? "נתונים מצרפיים בלבד — אפס שמירת היסטוריית גלישה או כתובות URL."
              : "Aggregate counts only — zero URLs or browsing history are ever stored."}
          </p>
        </div>

        <div
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border)",
          }}
          className="inline-flex rounded-xl border p-1 text-[12px] font-medium"
        >
          {(["7d", "30d"] as const).map((opt) => {
            const active = range === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setRange(opt)}
                style={{
                  backgroundColor: active ? "var(--bg-elev)" : "transparent",
                  color: active ? "var(--fg)" : "var(--fg-muted)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.1)" : "none",
                }}
                className="rounded-lg px-3 py-1 transition-all cursor-pointer"
              >
                {opt === "7d"
                  ? isHe
                    ? "7 ימים"
                    : "7 days"
                  : isHe
                    ? "30 ימים"
                    : "30 days"}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Crisp KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
          }}
          className="rounded-2xl border p-4"
        >
          <div className="flex items-center justify-between">
            <span style={{ color: "var(--fg-muted)" }} className="text-[12.5px] font-medium">
              {isHe ? "חסימות בתקופה" : "Blocked Requests"}
            </span>
            <ShieldCheck className="h-4 w-4" style={{ color: "var(--brand)" }} />
          </div>
          <div
            style={{ color: "var(--fg)" }}
            className="mt-2 text-[26px] font-bold tracking-tight tabular-nums"
          >
            {totalBlocked.toLocaleString()}
          </div>
          <div style={{ color: "var(--brand)" }} className="mt-1 text-[11.5px] font-medium">
            {isHe ? "נחסמו מקומית על המכשיר (< 1ms)" : "Blocked locally on-device (< 1ms)"}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
          }}
          className="rounded-2xl border p-4"
        >
          <div className="flex items-center justify-between">
            <span style={{ color: "var(--fg-muted)" }} className="text-[12.5px] font-medium">
              {isHe ? "תעבורה נקייה" : "Clean Traffic"}
            </span>
            <Activity className="h-4 w-4" style={{ color: "var(--brand)" }} />
          </div>
          <div
            style={{ color: "var(--fg)" }}
            className="mt-2 text-[26px] font-bold tracking-tight tabular-nums"
          >
            99.4%
          </div>
          <div style={{ color: "var(--fg-dim)" }} className="mt-1 text-[11.5px]">
            {isHe ? "גלישה מהירה ללא האטה" : "Native speed with DNS-only split tunnel"}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
          }}
          className="rounded-2xl border p-4"
        >
          <div className="flex items-center justify-between">
            <span style={{ color: "var(--fg-muted)" }} className="text-[12.5px] font-medium">
              {isHe ? "פרטיות מלאה" : "Zero-Knowledge Privacy"}
            </span>
            <Lock className="h-4 w-4" style={{ color: "var(--brand)" }} />
          </div>
          <div
            style={{ color: "var(--fg)" }}
            className="mt-2 text-[26px] font-bold tracking-tight"
          >
            0 URLs
          </div>
          <div style={{ color: "var(--fg-dim)" }} className="mt-1 text-[11.5px]">
            {isDemo
              ? isHe
                ? "נתוני הדגמה — מונים מצרפיים בלבד"
                : "Demo preview — aggregate counters only"
              : isHe
                ? "היסטוריית הגלישה לעולם לא נשמרת"
                : "Browsing history is never logged"}
          </div>
        </div>
      </div>

      {/* shadcn/ui Recharts Bar Chart #1: Daily Blocks */}
      <div
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
        }}
        className="rounded-2xl border p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 style={{ color: "var(--fg)" }} className="text-[14.5px] font-semibold">
              {isHe ? "חסימות יומיות" : "Daily Blocked Queries"}
            </h3>
            <p style={{ color: "var(--fg-dim)" }} className="text-[12px]">
              {isHe
                ? "מספר ניסיונות הגישה שנחסמו אוטומטית בכל יום"
                : "Automatic on-device DNS blocks per day"}
            </p>
          </div>
        </div>

        <div className="h-[240px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--fg-dim)", fontSize: 11.5 }}
              />
              <Tooltip
                cursor={{ fill: "var(--brand-soft)", opacity: 0.4 }}
                contentStyle={{
                  backgroundColor: "var(--bg-elev)",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "12px",
                  fontSize: "12.5px",
                  color: "var(--fg)",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
                }}
                formatter={(value) => [
                  `${value} ${isHe ? "חסימות" : "blocks"}`,
                  isHe ? "נחסמו" : "Blocked",
                ]}
              />
              <Bar
                dataKey="blocked"
                fill="var(--brand)"
                radius={[8, 8, 0, 0]}
                maxBarSize={42}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* shadcn/ui Recharts Bar Chart #2: Category Breakdown */}
      <div
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
        }}
        className="rounded-2xl border p-5"
      >
        <div className="mb-4">
          <h3 style={{ color: "var(--fg)" }} className="text-[14.5px] font-semibold">
            {isHe ? "התפלגות חסימות לפי קטגוריה" : "Blocks by Category"}
          </h3>
          <p style={{ color: "var(--fg-dim)" }} className="text-[12px]">
            {isHe
              ? "חלוקה מצרפית לפי סוגי איומים והסחות דעת"
              : "Aggregate breakdown across protection categories"}
          </p>
        </div>

        <div className="h-[230px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
            >
              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--fg-dim)", fontSize: 11.5 }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={118}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "var(--brand-soft)", opacity: 0.35 }}
                contentStyle={{
                  backgroundColor: "var(--bg-elev)",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "12px",
                  fontSize: "12.5px",
                  color: "var(--fg)",
                }}
                formatter={(value) => [
                  `${value} ${isHe ? "חסימות" : "blocks"}`,
                  isHe ? "סה״כ" : "Total",
                ]}
              />
              <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={22}>
                {categoryData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
