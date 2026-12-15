"use client";

import React, { useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Lock, ShieldCheck, User, Users } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { ShomerLogo } from "@/components/shomer-logo";
import type { AccountType, GuardianRequestDto, PublicDevice, PublicFamily } from "./types";

interface AuthGateProps {
  onAuthenticated: (data: {
    family: PublicFamily;
    devices: PublicDevice[];
    requests: GuardianRequestDto[];
  }) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";
  const Arrow = isHe ? ArrowLeft : ArrowRight;

  const [mode, setMode] = useState<"login" | "register">("login");
  const [accountType, setAccountType] = useState<AccountType>("personal");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mapAuthError = (
    action: "login" | "register" | "demo",
    code: string | undefined,
    serverMessage: string | undefined,
    retryAfterSeconds?: number
  ): string => {
    switch (code) {
      case "EMAIL_EXISTS":
        return isHe
          ? "כבר קיים חשבון עם כתובת האימייל הזו. נסה להתחבר."
          : "An account with this email already exists. Try signing in instead.";
      case "PASSWORD_TOO_SHORT":
        return isHe
          ? "הסיסמה קצרה מדי — נדרשים לפחות 6 תווים."
          : "Password is too short — please use at least 6 characters.";
      case "INVALID_EMAIL":
        return isHe
          ? "כתובת האימייל אינה תקינה."
          : "Please enter a valid email address.";
      case "RATE_LIMITED":
        return isHe
          ? retryAfterSeconds
            ? `יותר מדי ניסיונות. נסה שוב בעוד ${retryAfterSeconds} שניות.`
            : "יותר מדי ניסיונות. נסה שוב בעוד דקה."
          : retryAfterSeconds
            ? `Too many attempts. Please try again in ${retryAfterSeconds} seconds.`
            : "Too many attempts. Please try again in a minute.";
      case "DEMO_DISABLED":
        return isHe
          ? "חשבון ההדגמה מושבת בסביבה זו."
          : "Demo account is disabled in this environment.";
      case "INVALID_CREDENTIALS":
        if (action === "register") {
          return isHe
            ? "כתובת אימייל לא תקינה או סיסמה קצרה מדי (לפחות 6 תווים)."
            : "Invalid email address or password too short (minimum 6 characters).";
        }
        return isHe
          ? "אימייל או סיסמה שגויים. נסה שוב."
          : "Invalid email or password. Please try again.";
      default:
        if (serverMessage && !isHe) return serverMessage;
        return isHe
          ? "לא ניתן להשלים את הפעולה כרגע. בדוק את הפרטים ונסה שוב."
          : "Authentication failed. Please check your details and try again.";
    }
  };

  const submitAuth = async (action: "login" | "register" | "demo") => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "register"
            ? { action, email, password, name, accountType }
            : { action, email, password, name }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          mapAuthError(
            action,
            typeof data.code === "string" ? data.code : undefined,
            typeof data.error === "string" ? data.error : undefined,
            typeof data.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined
          )
        );
        return;
      }
      onAuthenticated({
        family: data.family,
        devices: data.devices ?? [],
        requests: data.requests ?? [],
      });
    } catch {
      setError(isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const pillars = isHe
    ? [
        "שליטה מרכזית על כל מכשירי הבית — אייפון, אנדרואיד ומחשב",
        "היסטוריית הגלישה לעולם לא נשמרת בשרתים שלנו",
        "נעילת שותף שמונעת שינוי או הסרה ללא אישור",
      ]
    : [
        "Manage every home device from one place — iPhone, Android, and Desktop",
        "Your browsing history is never stored on our servers",
        "Guardian PIN lock prevents unauthorized changes or removal",
      ];

  return (
    <div
      dir={dir}
      className="grid min-h-[calc(100vh-64px)] lg:grid-cols-2"
    >
      {/* Clean, Airy Form Side — zero cramped outer boxes */}
      <div className="flex flex-col justify-center px-5 py-8 sm:px-14 sm:py-14 lg:px-20">
        <div className="mx-auto w-full max-w-[430px]">
          <div className="mb-6 flex items-center gap-3 sm:mb-8">
            <ShomerLogo className="h-8 w-8 shrink-0" />
            <span
              style={{ color: "var(--fg-muted)" }}
              className="text-[13px] font-medium"
            >
              {isHe ? "אזור ניהול אישי ומשפחתי" : "Personal & Family Control Plane"}
            </span>
          </div>

          {/* Effortless Mode Switcher */}
          <div
            role="tablist"
            aria-label={isHe ? "בחירת פעולה" : "Choose authentication mode"}
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
              borderRadius: "var(--radius-control)",
            }}
            className="mb-6 grid grid-cols-2 gap-1 border p-1"
          >
            {(
              [
                { id: "login" as const, he: "כניסה לחשבון", en: "Sign in" },
                { id: "register" as const, he: "יצירת חשבון חינם", en: "Create account" },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(tab.id);
                    setError(null);
                  }}
                  style={{
                    backgroundColor: active ? "var(--bg-elev)" : "transparent",
                    color: active ? "var(--fg)" : "var(--fg-muted)",
                    borderColor: active ? "var(--border)" : "transparent",
                    borderRadius: "calc(var(--radius-control) - 4px)",
                  }}
                  className="min-h-[38px] border px-3 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  {isHe ? tab.he : tab.en}
                </button>
              );
            })}
          </div>

          <h1
            style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
            className="text-[26px] font-semibold leading-tight sm:text-3xl"
          >
            {mode === "login"
              ? isHe
                ? "שלום, טוב לראות אותך"
                : "Welcome back"
              : accountType === "personal"
                ? isHe
                  ? "יצירת חשבון אישי חינם"
                  : "Create your free personal account"
                : isHe
                  ? "יצירת חשבון משפחתי חינם"
                  : "Create your free family account"}
          </h1>

          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-2 text-[14.5px] leading-relaxed sm:text-[15px]"
          >
            {mode === "login"
              ? isHe
                ? "התחבר כדי לנהל את המכשירים ורמות ההגנה שלך."
                : "Sign in to manage your devices and protection levels."
              : isHe
                ? "תוך דקה תוכל לחבר אייפון, אנדרואיד ומחשב לחשבון אחד."
                : "Connect your iPhone, Android, and desktop in under a minute."}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAuth(mode);
            }}
            className="mt-6 space-y-4 sm:mt-7"
          >
            {mode === "register" && (
              <>
                <div
                  role="radiogroup"
                  aria-label={isHe ? "סוג החשבון" : "Account type"}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {(
                    [
                      {
                        value: "personal" as const,
                        icon: User,
                        title: isHe ? "חשבון אישי" : "Personal Account",
                        desc: isHe
                          ? "להגנה עצמית על המחשב והטלפון — עם השהיית זמן או קוד שותף"
                          : "Self-protection for your own devices — with Time-Delay or Accountability Partner PIN.",
                      },
                      {
                        value: "family" as const,
                        icon: Users,
                        title: isHe ? "חשבון משפחתי" : "Family Account",
                        desc: isHe
                          ? "לניהול כל מכשירי הבית, פרופילים לילדים ואישור בקשות"
                          : "Manage every home device, kids' profiles, and unlock approvals.",
                      },
                    ] as const
                  ).map((option) => {
                    const Icon = option.icon;
                    const selected = accountType === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setAccountType(option.value)}
                        style={{
                          backgroundColor: selected ? "var(--brand-soft)" : "var(--bg-card)",
                          borderColor: selected ? "var(--brand)" : "var(--border)",
                          borderRadius: "var(--radius-control)",
                        }}
                        className="flex flex-col items-start gap-1.5 border p-3.5 text-start transition-colors hover:border-[var(--brand)] cursor-pointer"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            style={{
                              color: selected ? "var(--brand)" : "var(--fg-muted)",
                            }}
                            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold"
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span style={{ color: "var(--fg)" }}>{option.title}</span>
                          </span>
                          {selected && (
                            <span
                              style={{
                                backgroundColor: "var(--brand)",
                                color: "var(--brand-fg)",
                              }}
                              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span
                          style={{ color: "var(--fg-muted)" }}
                          className="text-[11.5px] leading-snug"
                        >
                          {option.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label
                    style={{ color: "var(--fg-muted)" }}
                    className="mb-1.5 block text-[13px] font-medium"
                  >
                    {accountType === "personal"
                      ? isHe
                        ? "השם שלך"
                        : "Your name"
                      : isHe
                        ? "שם המשפחה"
                        : "Family name"}
                  </label>
                  <input
                    type="text"
                    dir={dir}
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      accountType === "personal"
                        ? isHe
                          ? "דניאל"
                          : "Alex"
                        : isHe
                          ? "משפחת כהן"
                          : "The Cohen Family"
                    }
                    className="shomer-input min-h-[44px] w-full px-4 py-3 text-[14.5px]"
                  />
                </div>
              </>
            )}

            <div>
              <label
                style={{ color: "var(--fg-muted)" }}
                className="mb-1.5 block text-[13px] font-medium"
              >
                {isHe ? "כתובת אימייל" : "Email address"}
              </label>
              <input
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isHe ? "name@example.com" : "Enter your email"}
                className="shomer-input min-h-[44px] w-full px-4 py-3 text-[14.5px]"
              />
            </div>

            <div>
              <label
                style={{ color: "var(--fg-muted)" }}
                className="mb-1.5 block text-[13px] font-medium"
              >
                {isHe ? "סיסמה" : "Password"}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isHe ? "לפחות 6 תווים" : "At least 6 characters"}
                className="shomer-input min-h-[44px] w-full px-4 py-3 text-[14.5px]"
              />
            </div>

            {error && (
              <div
                role="alert"
                style={{ borderRadius: "var(--radius-control)" }}
                className="flex items-start gap-2 border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[13px] font-medium text-red-500"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="t3-btn-primary mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 py-3.5 text-[15px] cursor-pointer disabled:opacity-60"
            >
              <span>
                {mode === "login"
                  ? isHe
                    ? "כניסה לחשבון"
                    : "Sign in"
                  : isHe
                    ? "יצירת חשבון חינם"
                    : "Create free account"}
              </span>
              <Arrow className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div style={{ backgroundColor: "var(--border)" }} className="h-px flex-1" />
              <span style={{ color: "var(--fg-dim)" }} className="text-[12px] font-medium">
                {isHe ? "או" : "or"}
              </span>
              <div style={{ backgroundColor: "var(--border)" }} className="h-px flex-1" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void submitAuth("demo")}
              className="t3-btn-ghost flex min-h-[44px] w-full items-center justify-center gap-2 px-4 py-3 text-[14px] cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
              <span>
                {isHe
                  ? "נסה מיד עם חשבון הדגמה (ללא הרשמה)"
                  : "Try instantly with Demo Account"}
              </span>
            </button>

            <div
              style={{ color: "var(--fg-muted)" }}
              className="pt-1.5 text-center text-[13.5px]"
            >
              {mode === "login" ? (
                <>
                  {isHe ? "עדיין אין לך חשבון? " : "New to Shomer? "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setError(null);
                    }}
                    style={{ color: "var(--brand)" }}
                    className="font-semibold hover:underline cursor-pointer"
                  >
                    {isHe ? "צור חשבון בחינם" : "Create a free account"}
                  </button>
                </>
              ) : (
                <>
                  {isHe ? "כבר יש לך חשבון? " : "Already have an account? "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError(null);
                    }}
                    style={{ color: "var(--brand)" }}
                    className="font-semibold hover:underline cursor-pointer"
                  >
                    {isHe ? "התחבר כאן" : "Sign in"}
                  </button>
                </>
              )}
            </div>

            {/* Mobile-only calm privacy reassurance */}
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-control)",
                color: "var(--fg-muted)",
              }}
              className="mt-2 flex items-center justify-center gap-2 border px-3.5 py-2.5 text-center text-[12px] lg:hidden"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--brand)" }} />
              <span>
                {isHe
                  ? "פרטיות מלאה • היסטוריית הגלישה לעולם לא נשמרת"
                  : "Privacy-first • Your browsing history is never stored"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Calm Enterprise Brand Sanctuary Panel */}
      <div
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
        }}
        className="relative hidden flex-col justify-between overflow-hidden border-s p-14 lg:flex"
      >
        <div
          style={{ backgroundColor: "var(--brand-soft)" }}
          className="pointer-events-none absolute -top-32 end-0 h-96 w-96 rounded-full blur-[120px]"
        />

        <div className="relative z-10 flex items-center gap-2 text-[13px]" style={{ color: "var(--fg-muted)" }}>
          <Lock className="h-4 w-4" style={{ color: "var(--brand)" }} />
          <span>{isHe ? "פרטיות מלאה • מוצפן מקצה לקצה" : "Privacy-first • On-device filtering"}</span>
        </div>

        <div className="relative z-10 max-w-md">
          <h2
            style={{ color: "var(--fg)", letterSpacing: "-0.03em" }}
            className="text-4xl font-semibold leading-[1.12]"
          >
            {isHe
              ? "שקט נפשי לכל המשפחה. בלי לוותר על פרטיות."
              : "Peace of mind for every family. Zero compromise on privacy."}
          </h2>

          <ul className="mt-8 space-y-4">
            {pillars.map((item) => (
              <li
                key={item}
                style={{ color: "var(--fg-muted)" }}
                className="flex items-start gap-3 text-[15px] leading-relaxed"
              >
                <span
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                  }}
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div style={{ color: "var(--fg-dim)" }} className="relative z-10 text-[12.5px]">
          {isHe
            ? "שומר — הגנה נקייה לאייפון, אנדרואיד ומחשב. חינם לקהילה."
            : "Shomer — Clean protection for iPhone, Android, and Desktop."}
        </div>
      </div>
    </div>
  );
}
