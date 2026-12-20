"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, LifeBuoy } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { WINDOWS_RESET_SCRIPT_URL } from "@/lib/downloads";
import { ANDROID_RELEASE_MANIFEST } from "@/lib/domain/app-updates";
import { ShomerLogo } from "./shomer-logo";

const GITHUB_RELEASES_URL =
  "https://github.com/Shomer-Plus/shomer/releases/latest";

export function Footer() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  return (
    <footer
      style={{
        borderTop: "1px solid var(--border)",
        backgroundColor: "var(--bg)",
      }}
      className="pt-14 pb-10 sm:pt-16 sm:pb-12"
    >
      <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="grid gap-10 pb-12 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_1fr_1.1fr] lg:gap-8">
          {/* Brand Column */}
          <div className="max-w-[340px]">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-90"
            >
              <ShomerLogo className="h-6 w-6 shrink-0" />
              <span
                style={{ color: "var(--fg)" }}
                className="font-display text-[17px] font-semibold tracking-[-0.02em]"
              >
                {isHe ? "שומר" : "Shomer"}
                <span style={{ color: "var(--brand-plus)" }}>+</span>
              </span>
            </Link>

            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-3.5 text-[13.5px] leading-relaxed"
            >
              {isHe
                ? "הגנה מקומית, מהירה ושקופה לכל מכשיר בבית — בקוד פתוח ובחינם לתמיד."
                : "Fast, private, on-device protection for every screen at home — open source and free forever."}
            </p>

            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                color: "var(--fg-muted)",
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-medium"
            >
              <span
                style={{ backgroundColor: "var(--brand-plus)" }}
                className="h-1.5 w-1.5 rounded-full"
              />
              <span>
                {isHe
                  ? `קוד פתוח · ₪0 לתמיד · v${ANDROID_RELEASE_MANIFEST.latestVersionName}`
                  : `Open Source · $0 Forever · v${ANDROID_RELEASE_MANIFEST.latestVersionName}`}
              </span>
            </div>
          </div>

          {/* Product Column */}
          <div>
            <h3
              style={{ color: "var(--fg)" }}
              className="font-mono text-[11px] font-semibold tracking-wider uppercase"
            >
              {isHe ? "מוצר" : "Product"}
            </h3>
            <ul
              style={{ color: "var(--fg-muted)" }}
              className="mt-4 space-y-2.5 text-[13.5px]"
            >
              <li>
                <Link
                  href="/#scenarios"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "איך זה עובד" : "How it works"}
                </Link>
              </li>
              <li>
                <Link
                  href="/compare"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "השוואה מול רימון ונטפרי" : "Compare Providers"}
                </Link>
              </li>
              <li>
                <Link
                  href="/#platforms"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "הורדה לכל המכשירים" : "All Downloads"}
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "החשבון המשפחתי" : "Family Dashboard"}
                </Link>
              </li>
            </ul>
          </div>

          {/* Ecosystem & Support Column */}
          <div>
            <h3
              style={{ color: "var(--fg)" }}
              className="font-mono text-[11px] font-semibold tracking-wider uppercase"
            >
              {isHe ? "קהילה ושותפים" : "Resources"}
            </h3>
            <ul
              style={{ color: "var(--fg-muted)" }}
              className="mt-4 space-y-2.5 text-[13.5px]"
            >
              <li>
                <Link
                  href="/guide"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "מדריך ושאלות נפוצות" : "Setup Guide & FAQ"}
                </Link>
              </li>
              <li>
                <Link
                  href="/reseller"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "משווקים (B2B)" : "Resellers (B2B)"}
                </Link>
              </li>
              <li>
                <Link
                  href="/support"
                  className="transition-colors hover:text-[var(--fg)]"
                >
                  {isHe ? "מרכז תמיכה" : "Support"}
                </Link>
              </li>
              <li>
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--fg)]"
                >
                  <span>{isHe ? "גרסאות ב-GitHub" : "GitHub Releases"}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />
                </a>
              </li>
            </ul>
          </div>

          {/* Network Safety Column */}
          <div>
            <h3
              style={{ color: "var(--fg)" }}
              className="font-mono text-[11px] font-semibold tracking-wider uppercase"
            >
              {isHe ? "בטיחות רשת" : "Network Safety"}
            </h3>
            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-4 text-[13px] leading-relaxed"
            >
              {isHe
                ? "נתקעתם בלי חיבור ב-Windows? סקריפט החירום משחזר הגדרות DNS ורשת בלחיצה אחת."
                : "Need an instant Windows network reset? Our standalone script restores DNS and firewall defaults in one click."}
            </p>
            <a
              href={WINDOWS_RESET_SCRIPT_URL}
              download
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                color: "var(--fg)",
              }}
              className="mt-3.5 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] font-medium transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
            >
              <LifeBuoy
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--brand)" }}
              />
              <span dir="ltr" className="font-mono text-[12px]">
                Reset-ShomerNetwork.ps1
              </span>
            </a>
          </div>
        </div>

        {/* Bottom Legal & Privacy Bar */}
        <div
          style={{
            borderTop: "1px solid var(--border)",
            color: "var(--fg-dim)",
          }}
          className="flex flex-col items-center justify-between gap-3 pt-6 text-[12.5px] sm:flex-row"
        >
          <div className="flex items-center gap-2">
            <span>
              {isHe ? (
                <>
                  © 2026 שומר
                  <span style={{ color: "var(--brand-plus)" }}>+</span> · קוד פתוח וחינם לתמיד
                </>
              ) : (
                <>
                  © 2026 Shomer
                  <span style={{ color: "var(--brand-plus)" }}>+</span> · Open source &amp; free forever
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span>
              {isHe
                ? "סינון מקומי · אפס איסוף היסטוריית גלישה"
                : "On-device filtering · Zero cloud browsing logs"}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
