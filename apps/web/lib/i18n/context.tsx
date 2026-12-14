"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { he, type Dictionary } from "./he";
import { en } from "./en";

export type Locale = "he" | "en";

interface LocaleContextValue {
  locale: Locale;
  t: Dictionary;
  toggleLocale: () => void;
  setLocale: (loc: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("he");

  useEffect(() => {
    const dict = locale === "he" ? he : en;
    document.documentElement.lang = dict.lang;
    document.documentElement.dir = dict.dir;
    window.localStorage.setItem("shomer-locale", locale);
  }, [locale]);

  const setLocale = (loc: Locale) => setLocaleState(loc);
  const toggleLocale = () => setLocaleState((prev) => (prev === "he" ? "en" : "he"));
  const t = locale === "he" ? he : en;

  return (
    <LocaleContext.Provider value={{ locale, t, toggleLocale, setLocale }}>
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
