"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { ShomerLogo } from "@/components/shomer-logo";
import type { OperatorPrincipal } from "@/lib/domain/tenant-auth";
import { ProvisioningPanel, type ProvisioningSessionDto } from "./provisioning-panel";

interface ResellerSummaryDto {
  reseller: {
    id: string;
    name: string;
    slug: string;
    contactEmail: string;
    seatQuota: number;
    status: "active" | "suspended";
  };
  usedSeats: number;
  remainingSeats: number;
  households: Array<{
    id: string;
    email: string;
    name: string;
    accountType: "personal" | "family";
    deviceCount: number;
    createdAt: string;
  }>;
}

export function ResellerPortalClient() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";

  const [loading, setLoading] = useState(true);
  const [operator, setOperator] = useState<OperatorPrincipal | null>(null);
  const [summary, setSummary] = useState<ResellerSummaryDto | null>(null);
  const [sessions, setSessions] = useState<ProvisioningSessionDto[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);

  // Auth form
  const [shopName, setShopName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Create customer household form
  const [custName, setCustName] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custPassword, setCustPassword] = useState("");
  const [custType, setCustType] = useState<"personal" | "family">("personal");
  const [creating, setCreating] = useState(false);

  const loadSummary = useCallback(async () => {
    const [sumRes, sessRes] = await Promise.all([
      fetch("/api/reseller/households"),
      fetch("/api/reseller/provisioning"),
    ]);
    if (sumRes.ok) {
      const data = (await sumRes.json()) as ResellerSummaryDto;
      setSummary(data);
    }
    if (sessRes.ok) {
      const data = (await sessRes.json()) as { sessions?: ProvisioningSessionDto[] };
      setSessions(data.sessions ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/reseller/auth")
      .then((r) => r.json())
      .then(async (data: { authenticated?: boolean; operator?: OperatorPrincipal | null }) => {
        if (!active) return;
        if (data.authenticated && data.operator) {
          setOperator(data.operator);
          await loadSummary();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadSummary]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload =
      authMode === "register"
        ? {
            action: "register",
            name: shopName,
            contactEmail: contactEmail || email,
            adminEmail: email,
            adminPassword: password,
          }
        : { action: "login", email, password };

    const res = await fetch("/api/reseller/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      operator?: OperatorPrincipal;
    };
    if (!res.ok || !data.operator) {
      setError(data.error ?? (isHe ? "שגיאת התחברות" : "Authentication failed"));
      return;
    }
    setOperator(data.operator);
    await loadSummary();
  };

  const handleLogout = async () => {
    await fetch("/api/reseller/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setOperator(null);
    setSummary(null);
  };

  const handleCreateHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/reseller/households", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: custName,
          email: custEmail,
          password: custPassword,
          accountType: custType,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? (isHe ? "יצירת לקוח נכשלה" : "Failed to create customer"));
        return;
      }
      setCustName("");
      setCustEmail("");
      setCustPassword("");
      await loadSummary();
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 text-center opacity-70" dir={dir}>
        {isHe ? "טוען פורטל משווקים..." : "Loading Reseller Portal..."}
      </div>
    );
  }

  if (!operator) {
    const Arrow = isHe ? ArrowLeft : ArrowRight;
    const resellerPillars = isHe
      ? [
          "התקנת אנדרואיד עסקי כשר (Device Owner) ואייפון Supervised תוך 5 דקות — על כל מכשיר",
          "ניהול מושבים (Seats) ולקוחות מבודדים לחלוטין תחת פורטל חנות אחד",
          "ללא תיווך חומרה יקר — הלקוח מביא מכשיר רגיל ואתה גובה עמלת התקנה ושירות הוגנת",
        ]
      : [
          "Provision Android Device Owner & Supervised iPhones in 5 minutes on any retail phone",
          "Strictly isolated multi-tenant Households & wholesale Seat quotas per shop",
          "Zero hardware markup — customers bring any device while you earn fair setup & service fees",
        ];

    return (
      <div dir={dir} className="grid min-h-[calc(100vh-64px)] lg:grid-cols-2">
        {/* Clean, Airy Form Side — matches flagship AuthGate */}
        <div className="flex flex-col justify-center px-6 py-14 sm:px-14 lg:px-20">
          <div className="mx-auto w-full max-w-[430px]">
            <div className="mb-8 flex items-center gap-3">
              <ShomerLogo className="h-8 w-8" />
              <span
                style={{ color: "var(--fg-muted)" }}
                className="text-[13px] font-medium"
              >
                {isHe ? "פורטל שותפים, חנויות ומוסדות (B2B)" : "B2B Partner & Reseller Portal"}
              </span>
            </div>

            <h1
              style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
              className="text-3xl font-semibold leading-tight"
            >
              {authMode === "login"
                ? isHe
                  ? "כניסה לפורטל המשווקים"
                  : "Reseller portal sign in"
                : isHe
                  ? "פתיחת חשבון חנות / טכנאי"
                  : "Register your partner shop"}
            </h1>

            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-2.5 text-[14.5px] leading-relaxed"
            >
              {authMode === "login"
                ? isHe
                  ? "נהל לקוחות, מושבים וסשני התקנה מונחים מלוח בקרה אחד."
                  : "Manage customer Households, wholesale Seats, and guided Provisioning Sessions."
                : isHe
                  ? "התחל להתקין הגנה מקצועית על אייפון ואנדרואיד ללקוחות שלך בתוך דקות."
                  : "Start provisioning protected iPhones and Android business phones in minutes."}
            </p>

            {/* Segmented Mode Switcher */}
            <div
              className="mt-7 grid grid-cols-2 gap-1 rounded-xl p-1"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setError(null);
                }}
                className="rounded-lg py-2 text-[13px] font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: authMode === "login" ? "var(--bg-elev)" : "transparent",
                  color: authMode === "login" ? "var(--fg)" : "var(--fg-muted)",
                  boxShadow: authMode === "login" ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
                }}
              >
                {isHe ? "כניסה" : "Sign In"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setError(null);
                }}
                className="rounded-lg py-2 text-[13px] font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: authMode === "register" ? "var(--bg-elev)" : "transparent",
                  color: authMode === "register" ? "var(--fg)" : "var(--fg-muted)",
                  boxShadow: authMode === "register" ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
                }}
              >
                {isHe ? "פתיחת חנות חדשה" : "Register Shop"}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13.5px] text-red-400"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              {authMode === "register" && (
                <>
                  <div className="space-y-1.5">
                    <label
                      className="block text-[13px] font-medium"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {isHe ? "שם החנות / המוסד" : "Shop / Institution Name"}
                    </label>
                    <input
                      required
                      dir={dir}
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder={isHe ? "למשל: סלולר כשר ירושלים" : "e.g. Jerusalem Kosher Mobile"}
                      className="shomer-input w-full px-4 py-3 text-start text-[14.5px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      className="block text-[13px] font-medium"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {isHe ? "אימייל ליצירת קשר (אופציונלי)" : "Contact Email (optional)"}
                    </label>
                    <input
                      type="email"
                      dir={dir}
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="contact@yourshop.com"
                      className="shomer-input w-full px-4 py-3 text-start text-[14.5px]"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label
                  className="block text-[13px] font-medium"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {isHe ? "אימייל מנהל" : "Admin Email"}
                </label>
                <input
                  required
                  type="email"
                  dir={dir}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@yourshop.com"
                  className="shomer-input w-full px-4 py-3 text-start text-[14.5px]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  className="block text-[13px] font-medium"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {isHe ? "סיסמה" : "Password"}
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  dir={dir}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isHe ? "לפחות 8 תווים" : "Minimum 8 characters"}
                  className="shomer-input w-full px-4 py-3 text-start text-[14.5px]"
                />
              </div>

              <button
                type="submit"
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 py-3.5 text-[14.5px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
              >
                <span>
                  {authMode === "register"
                    ? isHe
                      ? "צור חשבון משווק"
                      : "Create Reseller Account"
                    : isHe
                      ? "התחבר לפורטל"
                      : "Sign In to Portal"}
                </span>
                <Arrow className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Calm Enterprise B2B Sanctuary Panel — matches AuthGate */}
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

          <div
            className="relative z-10 flex items-center gap-2 text-[13px]"
            style={{ color: "var(--fg-muted)" }}
          >
            <Building2 className="h-4 w-4" style={{ color: "var(--brand)" }} />
            <span>
              {isHe ? "תשתית B2B מאובטחת • הפרדת טננטים מלאה" : "Enterprise B2B • Strict Multi-Tenant Isolation"}
            </span>
          </div>

          <div className="relative z-10 max-w-md">
            <h2
              style={{ color: "var(--fg)", letterSpacing: "-0.03em" }}
              className="text-4xl font-semibold leading-[1.12]"
            >
              {isHe
                ? "הפוך כל טלפון רגיל למכשיר מוגן תוך 5 דקות."
                : "Turn any retail smartphone into a protected device in 5 minutes."}
            </h2>

            <ul className="mt-8 space-y-4">
              {resellerPillars.map((item) => (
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

          <div
            style={{ color: "var(--fg-dim)" }}
            className="relative z-10 flex items-center gap-2 text-[12.5px]"
          >
            <Lock className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
            <span>
              {isHe
                ? "שומר+ B2B — כלל Never-Drop-Protection מבטיח שלקוחות לעולם לא נשארים חשופים."
                : "Shomer+ B2B — Never-Drop-Protection guarantees customers are never left unprotected."}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 space-y-8" dir={dir}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-500 text-xs font-semibold uppercase">
            <ShieldCheck className="h-4 w-4" />
            {isHe ? "פורטל משווקים מאומת" : "Verified Reseller Tenant"}
          </div>
          <h1 className="text-2xl font-bold mt-1">
            {summary?.reseller.name ?? operator.email}
          </h1>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm"
          style={{ borderColor: "var(--border)" }}
        >
          <LogOut className="h-4 w-4" />
          {isHe ? "התנתקות" : "Sign Out"}
        </button>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border p-4" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs opacity-70">{isHe ? "מכסת מושבים (Seats)" : "Seat Quota"}</div>
            <div className="text-2xl font-bold mt-1">{summary.reseller.seatQuota}</div>
          </div>
          <div className="rounded-xl border p-4" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs opacity-70">{isHe ? "בשימוש" : "Used Seats"}</div>
            <div className="text-2xl font-bold mt-1">{summary.usedSeats}</div>
          </div>
          <div className="rounded-xl border p-4" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs opacity-70">{isHe ? "נותרו להקצאה" : "Remaining Seats"}</div>
            <div className="text-2xl font-bold mt-1 text-emerald-500">{summary.remainingSeats}</div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="rounded-2xl border p-5 space-y-4" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-500" />
            <h2 className="font-semibold">
              {isHe ? "לקוחות מנוהלים (Households)" : "Managed Households"}
            </h2>
          </div>

          {!summary || summary.households.length === 0 ? (
            <p className="text-sm opacity-70">
              {isHe
                ? "עדיין לא הוקמו לקוחות תחת החנות שלך. צור לקוח ראשון משמאל."
                : "No managed households yet. Create your first customer on the side."}
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {summary.households.map((h) => (
                <div key={h.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-sm">{h.name}</div>
                    <div className="text-xs opacity-70">{h.email}</div>
                  </div>
                  <div className="text-xs opacity-80">
                    {h.accountType === "personal"
                      ? isHe
                        ? "אישי"
                        : "Personal"
                      : isHe
                        ? "משפחתי"
                        : "Family"}{" "}
                    · {h.deviceCount} {isHe ? "מכשירים" : "devices"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleCreateHousehold}
          className="rounded-2xl border p-5 space-y-3 h-fit"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Plus className="h-4 w-4 text-emerald-500" />
            {isHe ? "הקמת לקוח חדש" : "New Managed Household"}
          </div>
          <input
            required
            value={custName}
            onChange={(e) => setCustName(e.target.value)}
            placeholder={isHe ? "שם הלקוח / משפחה" : "Customer / Family Name"}
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          />
          <input
            required
            type="email"
            value={custEmail}
            onChange={(e) => setCustEmail(e.target.value)}
            placeholder={isHe ? "אימייל הלקוח" : "Customer Email"}
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          />
          <input
            required
            type="password"
            minLength={6}
            value={custPassword}
            onChange={(e) => setCustPassword(e.target.value)}
            placeholder={isHe ? "סיסמה ראשונית ללקוח" : "Initial Customer Password"}
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          />
          <select
            value={custType}
            onChange={(e) => setCustType(e.target.value as "personal" | "family")}
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            <option value="personal">{isHe ? "חשבון אישי / עסקי" : "Personal / Business"}</option>
            <option value="family">{isHe ? "חשבון משפחתי" : "Family"}</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-lg bg-emerald-500 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50 transition"
          >
            {creating
              ? isHe
                ? "יוצר..."
                : "Creating..."
              : isHe
                ? "הקם לקוח חדש"
                : "Create Household"}
          </button>
        </form>
      </div>

      {summary && (
        <ProvisioningPanel
          isHe={isHe}
          households={summary.households}
          sessions={sessions}
          onCreated={loadSummary}
        />
      )}
    </div>
  );
}
