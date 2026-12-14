"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Globe, Moon, Sun } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useTheme } from "@/lib/theme/context";
import { ShomerLogo } from "./shomer-logo";

export function Navbar() {
  const { locale, toggleLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const isHe = locale === "he";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      style={{
        backgroundColor: "var(--nav-bg)",
        borderBottom: scrolled ? "1px solid var(--border)" : "1px solid transparent",
      }}
      className="sticky top-0 z-50 h-[61px] backdrop-blur-[18px] transition-colors"
    >
      <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between px-5 sm:px-8">
        {/* Brand Mark */}
        <a href="#top" className="flex items-center gap-2">
          <ShomerLogo className="h-6 w-6" />
          <span
            style={{ color: "var(--fg)" }}
            className="font-display text-[15px] font-semibold tracking-[-0.025em]"
          >
            {isHe ? "שומר" : "Shomer"}
          </span>
        </a>

        {/* Clean Typographic Links — no MIT badge, smooth toggles */}
        <div className="flex items-center gap-5 text-[13px]">
          <a
            href="#scenarios"
            style={{ color: "var(--fg-muted)" }}
            className="hidden transition-colors hover:text-[var(--fg)] md:inline"
          >
            {isHe ? "איך זה עובד" : "How it works"}
          </a>
          <a
            href="#platforms"
            style={{ color: "var(--fg-muted)" }}
            className="hidden transition-colors hover:text-[var(--fg)] md:inline"
          >
            {isHe ? "הורדה למכשירים" : "Download"}
          </a>
          <a
            href="#lock"
            style={{ color: "var(--fg-muted)" }}
            className="hidden transition-colors hover:text-[var(--fg)] md:inline"
          >
            {isHe ? "נעילת שותף" : "Guardian Lock"}
          </a>

          <button
            type="button"
            onClick={toggleLocale}
            style={{ color: "var(--fg-muted)" }}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
            aria-label="Toggle Language"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{isHe ? "English" : "עברית"}</span>
          </button>

          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            style={{ color: "var(--fg-muted)" }}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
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
