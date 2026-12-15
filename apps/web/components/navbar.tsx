"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Globe, Moon, Sun } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useTheme } from "@/lib/theme/context";
import { ShomerLogo } from "./shomer-logo";

export function Navbar() {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const isHe = locale === "he";
  const inWorkspace = pathname?.startsWith("/dashboard") || pathname?.startsWith("/reseller");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      style={{
        backgroundColor: scrolled ? "var(--nav-bg)" : "transparent",
        borderBottom: scrolled ? "1px solid var(--border)" : "1px solid transparent",
        backdropFilter: scrolled ? "blur(20px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(20px)" : "none",
      }}
      className="sticky top-0 z-50 h-[64px] transition-all duration-300"
    >
      <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between gap-2 px-4 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr]">
        {/* Start: Brand Logo */}
        <Link href="/" className="flex w-fit shrink-0 items-center gap-2 sm:gap-2.5">
          <ShomerLogo className="h-6 w-6 shrink-0" />
          <span
            style={{ color: "var(--fg)" }}
            className="font-display text-[16px] font-semibold tracking-[-0.02em]"
          >
            {isHe ? "שומר" : "Shomer"}
            <span style={{ color: "#a3e635" }}>+</span>
          </span>
        </Link>

        {/* Center: Crisp Navigation Links */}
        <nav
          aria-label={isHe ? "ניווט ראשי" : "Main navigation"}
          className="hidden items-center gap-7 text-[13px] md:flex"
        >
          <Link
            href="/#scenarios"
            style={{ color: "var(--fg-muted)" }}
            className="transition-colors hover:text-[var(--fg)]"
          >
            {isHe ? "איך זה עובד" : "How it works"}
          </Link>
          <Link
            href="/#compare"
            style={{ color: "var(--fg-muted)" }}
            className="transition-colors hover:text-[var(--fg)]"
          >
            {isHe ? "השוואה" : "Compare"}
          </Link>
          <Link
            href="/#platforms"
            style={{ color: "var(--fg-muted)" }}
            className="transition-colors hover:text-[var(--fg)]"
          >
            {isHe ? "הורדה" : "Download"}
          </Link>
          <Link
            href="/#pricing"
            style={{ color: "var(--fg-muted)" }}
            className="transition-colors hover:text-[var(--fg)]"
          >
            {isHe ? "שקיפות" : "Transparency"}
          </Link>
          <Link
            href="/reseller"
            style={{ color: "var(--fg-muted)" }}
            className="transition-colors hover:text-[var(--fg)]"
          >
            {isHe ? "משווקים (B2B)" : "Resellers"}
          </Link>
          <Link
            href="/support"
            style={{ color: "var(--fg-muted)" }}
            className="transition-colors hover:text-[var(--fg)]"
          >
            {isHe ? "תמיכה" : "Support"}
          </Link>
        </nav>

        {/* End: Dashboard Pill (hidden inside workspaces) + Language & Dark/Light Toggle */}
        <div className="flex shrink-0 items-center justify-end gap-2 text-[13px] sm:gap-3">
          {!inWorkspace && (
            <Link
              href="/dashboard"
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
              }}
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-semibold tracking-[-0.01em] transition-opacity hover:opacity-90 sm:px-3.5 sm:text-[12.5px]"
            >
              <span className="sm:hidden">{isHe ? "דשבורד" : "Dashboard"}</span>
              <span className="hidden sm:inline">
                {isHe ? "כניסה לחשבון" : "Dashboard"}
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleLocale}
            style={{ color: "var(--fg-muted)" }}
            className="inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer sm:px-2.5"
            aria-label="Toggle Language"
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{isHe ? "English" : "עברית"}</span>
          </button>

          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            style={{ color: "var(--fg-muted)" }}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
            aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            title={theme === "dark" ? "Light Mode" : "Dark Mode"}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ rotate: -60, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 60, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.2 }}
                className="flex items-center justify-center"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>
    </header>
  );
}
