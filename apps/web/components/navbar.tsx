"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Globe, Menu, Moon, Sun, X } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useTheme } from "@/lib/theme/context";
import { ShomerLogo } from "./shomer-logo";

export function Navbar() {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isHe = locale === "he";
  const inWorkspace = pathname?.startsWith("/dashboard") || pathname?.startsWith("/reseller");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { href: "/#scenarios", label: isHe ? "איך זה עובד" : "How it works" },
    { href: "/#compare", label: isHe ? "השוואה" : "Compare" },
    { href: "/#platforms", label: isHe ? "הורדה" : "Download" },
    { href: "/#pricing", label: isHe ? "שקיפות" : "Transparency" },
    { href: "/reseller", label: isHe ? "משווקים (B2B)" : "Resellers" },
    { href: "/support", label: isHe ? "תמיכה" : "Support" },
  ];

  return (
    <header
      style={{
        backgroundColor: scrolled || mobileMenuOpen ? "var(--nav-bg)" : "transparent",
        borderBottom: scrolled || mobileMenuOpen ? "1px solid var(--border)" : "1px solid transparent",
        backdropFilter: scrolled || mobileMenuOpen ? "blur(20px)" : "none",
        WebkitBackdropFilter: scrolled || mobileMenuOpen ? "blur(20px)" : "none",
      }}
      className="sticky top-0 z-50 transition-all duration-300"
    >
      <div className="mx-auto flex h-[64px] max-w-[1240px] items-center justify-between gap-2 px-4 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr]">
        {/* Start: Brand Logo */}
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex w-fit shrink-0 items-center gap-2 sm:gap-2.5"
        >
          <ShomerLogo className="h-6 w-6 shrink-0" />
          <span
            style={{ color: "var(--fg)" }}
            className="font-display text-[16px] font-semibold tracking-[-0.02em]"
          >
            {isHe ? "שומר" : "Shomer"}
            <span style={{ color: "var(--brand-plus)" }}>+</span>
          </span>
        </Link>

        {/* Center: Crisp Desktop Navigation Links */}
        <nav
          aria-label={isHe ? "ניווט ראשי" : "Main navigation"}
          className="hidden items-center gap-7 text-[13px] md:flex"
        >
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              style={{ color: pathname === item.href ? "var(--fg)" : "var(--fg-muted)" }}
              className="transition-colors hover:text-[var(--fg)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* End: Dashboard Pill + Language & Dark/Light Toggle + Mobile Menu Button */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 text-[13px] sm:gap-2.5">
          {!inWorkspace && (
            <Link
              href="/dashboard"
              onClick={() => setMobileMenuOpen(false)}
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
              }}
              className="inline-flex min-h-[36px] items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold tracking-[-0.01em] transition-opacity hover:opacity-90"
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
            className="inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
            aria-label="Toggle Language"
          >
            <Globe className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">{isHe ? "English" : "עברית"}</span>
          </button>

          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            style={{ color: "var(--fg-muted)" }}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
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

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            style={{ color: "var(--fg)" }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] md:hidden cursor-pointer"
            aria-label={mobileMenuOpen ? (isHe ? "סגור תפריט" : "Close menu") : (isHe ? "פתח תפריט" : "Open menu")}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Clean Mobile Slide-Down Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            aria-label={isHe ? "תפריט מובייל" : "Mobile navigation"}
            style={{ borderTop: "1px solid var(--border)" }}
            className="overflow-hidden px-5 pb-5 pt-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  color: pathname === "/dashboard" ? "var(--brand)" : "var(--fg)",
                }}
                className="flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold transition-colors hover:bg-[var(--bg-subtle)]"
              >
                {isHe ? "לוח בקרה (אישי / משפחתי)" : "Dashboard (Personal / Family)"}
              </Link>
              {navLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    color: pathname === item.href ? "var(--brand)" : "var(--fg-muted)",
                  }}
                  className="flex min-h-[42px] items-center rounded-xl px-3 text-[14.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  toggleLocale();
                  setMobileMenuOpen(false);
                }}
                style={{
                  color: "var(--fg-muted)",
                  borderTop: "1px solid var(--border)",
                }}
                className="mt-2 flex min-h-[44px] items-center gap-2 pt-3 px-3 text-start text-[14px] font-medium cursor-pointer"
              >
                <Globe className="h-4 w-4" style={{ color: "var(--brand)" }} />
                <span>{isHe ? "Switch to English" : "עבור לעברית"}</span>
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
