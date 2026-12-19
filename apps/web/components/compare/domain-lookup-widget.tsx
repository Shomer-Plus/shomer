"use client";

import React, { useState } from "react";
import { CheckCircle2, Lock, Search, ShieldCheck } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { inspectDomainAcrossTiers } from "@/lib/domain/domain-lookup";

const QUICK_EXAMPLES = [
  "tiktok.com",
  "youtube.com",
  "dirshu.co.il",
  "gov.il",
  "pornhub.com",
] as const;

export function DomainLookupWidget() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const [input, setInput] = useState("tiktok.com");

  const report = inspectDomainAcrossTiers(input);

  return (
    <section
      aria-label={isHe ? "בדיקת שקיפות דומיין" : "Domain Transparency Lookup"}
      className="mx-auto max-w-5xl px-6 py-10"
    >
      <div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-[#a3e635]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[var(--fg)] sm:text-2xl">
              {isHe
                ? "בדוק בעצמך: איך שומר+ מתייחס לכל אתר"
                : "Test It Yourself: Live Shomer+ Domain Policy Lookup"}
            </h2>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              {isHe
                ? "הקלד כל כתובת אתר כדי לראות מיידית מה חסום ומה פתוח בכל רמת הגנה — בדיקה מקומית של מדיניות השכבות וזיהוי IDN (ללא שליחת מידע לשרת)."
                : "Type any domain to inspect instant static policy-tier rules and IDN homograph checks across every protection tier — zero tracking, 100% local evaluation."}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[var(--fg-dim)]" />
            <input
              type="text"
              dir="ltr"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. tiktok.com, dirshu.co.il"
              aria-label={isHe ? "הקלד דומיין לבדיקה" : "Enter domain to test"}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-3 pr-10 pl-4 font-mono text-sm text-[var(--fg)] outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_EXAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setInput(sample)}
                className={`rounded-full px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                  report.normalizedDomain === sample
                    ? "bg-[var(--inv-bg)] text-[var(--inv-fg)]"
                    : "border border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {report.isValid ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {report.verdicts.map((v) => (
              <div
                key={v.tierId}
                className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--fg)]">
                    {isHe ? v.labelHe : v.labelEn}
                  </span>
                  {v.blocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      <Lock className="h-3 w-3" />
                      {isHe ? "חסום" : "Blocked"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-[#34d399]">
                      <CheckCircle2 className="h-3 w-3" />
                      {isHe ? "פתוח" : "Allowed"}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--fg-muted)]">
                  {isHe ? v.reasonHe : v.reasonEn}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-xs text-[var(--fg-dim)]">
            {isHe
              ? "הקלד שם דומיין תקין (למשל tiktok.com או dirshu.co.il)."
              : "Enter a valid domain name (e.g. tiktok.com or dirshu.co.il)."}
          </p>
        )}
      </div>
    </section>
  );
}
