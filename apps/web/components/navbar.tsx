"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ExternalLink, Globe, Menu, Moon, ShieldCheck, Star, Sun, X } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { useTheme } from "@/lib/theme/context";
import { ShomerLogo } from "./shomer-logo";

const GITHUB_REPO_URL = "https://github.com/Shomer-Plus/shomer";

function GitHubSvgIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [githubModalOpen, setGithubModalOpen] = useState(false);
  const isHe = locale === "he";
  const inWorkspace = pathname?.startsWith("/dashboard") || pathname?.startsWith("/reseller");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!githubModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGithubModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [githubModalOpen]);

  const navLinks = [
    { href: "/#scenarios", label: isHe ? "איך זה עובד" : "How it works" },
    { href: "/#compare", label: isHe ? "השוואה" : "Compare" },
    { href: "/#platforms", label: isHe ? "הורדה" : "Download" },
    { href: "/reseller", label: isHe ? "משווקים" : "Resellers" },
    { href: "/support", label: isHe ? "תמיכה" : "Support" },
  ];

  return (
    <>
    <header
      style={{
        backgroundColor: scrolled || mobileMenuOpen ? "var(--nav-bg)" : "transparent",
        boxShadow: scrolled || mobileMenuOpen ? "inset 0 -1px 0 var(--border)" : "none",
        backdropFilter: scrolled || mobileMenuOpen ? "blur(20px)" : "none",
        WebkitBackdropFilter: scrolled || mobileMenuOpen ? "blur(20px)" : "none",
      }}
      className="sticky top-0 z-50 h-[64px] transition-all duration-300"
    >
      <div className="relative mx-auto flex h-[64px] max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-8">
        {/* Start: Brand Logo */}
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex shrink-0 items-center gap-2 sm:gap-2.5"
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

        {/* Center: True Mathematical Center (aligns pixel-for-pixel above Hero) */}
        <nav
          aria-label={isHe ? "ניווט ראשי" : "Main navigation"}
          className="hidden items-center gap-6 text-[13.5px] font-medium lg:absolute lg:left-1/2 lg:flex lg:-translate-x-1/2"
        >
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              style={{ color: pathname === item.href ? "var(--fg)" : "var(--fg-muted)" }}
              className="whitespace-nowrap transition-colors hover:text-[var(--fg)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* End: Utility Controls (GitHub icon-only, Lang, Theme) + Divider + Primary CTA */}
        <div className="flex shrink-0 items-center gap-1 text-[13px] sm:gap-1.5">
          <button
            type="button"
            onClick={() => setGithubModalOpen(true)}
            style={{ color: "var(--fg-muted)" }}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
            aria-label={isHe ? "קוד פתוח ב-GitHub" : "Open Source on GitHub"}
            title={isHe ? "קוד פתוח ב-GitHub" : "Open Source on GitHub"}
          >
            <GitHubSvgIcon className="h-[18px] w-[18px] shrink-0" />
          </button>

          <button
            type="button"
            onClick={toggleLocale}
            style={{ color: "var(--fg-muted)" }}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
            aria-label="Toggle Language"
          >
            <Globe className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">{isHe ? "EN" : "עב"}</span>
          </button>

          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            style={{ color: "var(--fg-muted)" }}
            className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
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

          {!inWorkspace && (
            <>
              <span
                aria-hidden="true"
                style={{ backgroundColor: "var(--border)" }}
                className="mx-1 hidden h-4 w-px sm:inline-block"
              />
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                }}
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-[12.5px] font-semibold tracking-[-0.01em] transition-opacity hover:opacity-90"
              >
                <span className="sm:hidden">{isHe ? "דשבורד" : "Dashboard"}</span>
                <span className="hidden sm:inline">
                  {isHe ? "כניסה לחשבון" : "Dashboard"}
                </span>
              </Link>
            </>
          )}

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
                  setMobileMenuOpen(false);
                  setGithubModalOpen(true);
                }}
                style={{
                  color: "var(--fg)",
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg-card)",
                }}
                className="mt-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-[14px] font-semibold transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <GitHubSvgIcon className="h-4 w-4 shrink-0" />
                <span>{isHe ? "קוד פתוח ב-GitHub" : "Open Source on GitHub"}</span>
              </button>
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

    {/* Sleek Centered Open-Source / GitHub Modal */}
    <AnimatePresence>
      {githubModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setGithubModalOpen(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="github-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            dir={isHe ? "rtl" : "ltr"}
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
            }}
            className="relative w-full max-w-[420px] rounded-3xl border p-7 text-center shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setGithubModalOpen(false)}
              style={{ color: "var(--fg-muted)" }}
              className="absolute end-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
              aria-label={isHe ? "סגור" : "Close"}
            >
              <X className="h-4 w-4" />
            </button>

            <div
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border)",
                color: "var(--fg)",
              }}
              className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border"
            >
              <GitHubSvgIcon className="h-7 w-7" />
            </div>

            <h2
              id="github-modal-title"
              style={{ color: "var(--fg)" }}
              className="text-[20px] font-bold tracking-[-0.02em]"
            >
              {isHe ? "שומר+ הוא 100% קוד פתוח" : "Shomer+ is 100% Open Source"}
            </h2>

            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-2 text-[14px] leading-relaxed"
            >
              {isHe
                ? "כל שורת קוד שקופה ופתוחה לביקורת — ללא מנויים, ללא איסוף היסטוריית גלישה, וללא תלות בענן מסחרי. כוכב ב-GitHub עוזר לעוד משפחות לגלות את המיזם."
                : "Every line of code is open for audit — zero subscriptions, zero browsing logs, and zero commercial lock-in. A star on GitHub helps more families discover Shomer+."}
            </p>

            <div
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border)",
                color: "var(--fg-muted)",
              }}
              className="mt-4 flex items-center justify-center gap-2 rounded-2xl border px-3.5 py-2.5 text-[12.5px]"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
              <span>
                {isHe
                  ? "רישיון קוד פתוח · בנייה שקופה ב-GitHub Actions"
                  : "Open-Source License · Reproducible GitHub Actions Builds"}
              </span>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setGithubModalOpen(false)}
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[14.5px] font-semibold transition-opacity hover:opacity-90"
              >
                <Star className="h-4 w-4" style={{ color: "var(--brand-plus)" }} />
                <span>{isHe ? "תנו לנו כוכב ב-GitHub" : "Star Shomer+ on GitHub"}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>

              <button
                type="button"
                onClick={() => setGithubModalOpen(false)}
                style={{ color: "var(--fg-muted)" }}
                className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl text-[13.5px] font-medium transition-colors hover:text-[var(--fg)] cursor-pointer"
              >
                {isHe ? "סגור" : "Close"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
