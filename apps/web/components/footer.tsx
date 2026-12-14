"use client";

import React from "react";
import Link from "next/link";
import { useLocale } from "@/lib/i18n/context";
import { ShomerLogo } from "./shomer-logo";

export function Footer() {
  const { locale } = useLocale();
  const isHe = locale === "he";

  return (
    <footer
      style={{ borderTop: "1px solid var(--border)" }}
      className="py-8"
    >
      <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-4 px-5 sm:flex-row sm:px-8">
        <div className="flex items-center gap-2.5 text-[13px]" style={{ color: "var(--fg-dim)" }}>
          <ShomerLogo className="h-5 w-5" />
          <span>
            {isHe
              ? "© 2026 שומר+ · קוד פתוח וחינם לתמיד"
              : "© 2026 Shomer+ · Open source & free forever"}
          </span>
        </div>

        <div
          style={{ color: "var(--fg-muted)" }}
          className="flex flex-wrap items-center gap-5 text-[13px]"
        >
          <a href="#top" className="transition-colors hover:text-[var(--fg)]">
            {isHe ? "ראשי" : "Home"}
          </a>
          <Link href="/dashboard" className="transition-colors hover:text-[var(--fg)]">
            {isHe ? "החשבון המשפחתי" : "Family Dashboard"}
          </Link>
          <a href="#scenarios" className="transition-colors hover:text-[var(--fg)]">
            {isHe ? "איך זה עובד" : "How it works"}
          </a>
          <a href="#compare" className="transition-colors hover:text-[var(--fg)]">
            {isHe ? "השוואה" : "Compare"}
          </a>
          <a href="#platforms" className="transition-colors hover:text-[var(--fg)]">
            {isHe ? "הורדה לכל המכשירים" : "Downloads"}
          </a>
        </div>
      </div>
    </footer>
  );
}
