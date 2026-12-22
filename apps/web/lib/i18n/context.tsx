"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";

export type Locale = "he" | "en";

interface LocaleContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  toggleLocale: () => void;
  setLocale: (loc: Locale) => void;
}

const STORAGE_KEY = "shomer-locale";

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("he");
  const hydratedRef = useRef(false);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      try {
        const urlLang = new URLSearchParams(window.location.search).get("lang");
        if (urlLang === "he" || urlLang === "en") {
          setLocaleState(urlLang);
        } else {
          const saved = window.localStorage.getItem(STORAGE_KEY);
          if (saved === "he" || saved === "en") {
            setLocaleState(saved);
          }
        }
      } catch {
        // Ignore storage errors (private browsing / disabled storage)
      } finally {
        hydratedRef.current = true;
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    const dir = locale === "he" ? "rtl" : "ltr";
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    if (hydratedRef.current) {
      try {
        window.localStorage.setItem(STORAGE_KEY, locale);
      } catch {
        // Ignore storage errors
      }
    }
  }, [locale]);

  const setLocale = (loc: Locale) => {
    hydratedRef.current = true;
    setLocaleState(loc);
  };

  const toggleLocale = () => {
    hydratedRef.current = true;
    setLocaleState((prev) => (prev === "he" ? "en" : "he"));
  };

  const dir: "rtl" | "ltr" = locale === "he" ? "rtl" : "ltr";

  return (
    <LocaleContext.Provider value={{ locale, dir, toggleLocale, setLocale }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used inside LocaleProvider");
  }
  return ctx;
}
