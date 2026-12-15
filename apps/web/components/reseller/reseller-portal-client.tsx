"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  User,
  Users,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { ShomerLogo } from "@/components/shomer-logo";
import { Modal } from "@/components/ui/modal";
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

  // Create customer household modal
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string | null>(null);
  const [addCustomerOpen, setAddCustomerOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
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
      setAddCustomerOpen(false);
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

  const households = summary?.households ?? [];
  const selectedHousehold =
    households.find((h) => h.id === selectedHouseholdId) ?? households[0] ?? null;
  const seatPct = summary
    ? Math.min(100, Math.round((summary.usedSeats / Math.max(1, summary.reseller.seatQuota)) * 100))
    : 0;

  return (
    <div dir={dir} className="mx-auto max-w-[1240px] overflow-x-clip px-4 py-6 sm:px-8 sm:py-10">
      {error && (
        <div
          role="alert"
          style={{ borderRadius: "var(--radius-control)" }}
          className="mb-6 flex items-center justify-between gap-3 border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13.5px] text-red-400"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-full p-1 hover:bg-red-500/20 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[270px_1fr] lg:gap-10">
        {/* Calm Sidebar — Exact architectural match to /dashboard */}
        <aside className="min-w-0 space-y-6 lg:space-y-8">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div style={{ color: "var(--fg)" }} className="truncate text-[17px] font-semibold">
                  {summary?.reseller.name ?? operator.email}
                </div>
                <div style={{ color: "var(--fg-dim)" }} className="truncate text-[12.5px]">
                  {operator.email}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                style={{ color: "var(--fg-dim)" }}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                title={isHe ? "התנתק" : "Sign out"}
                aria-label={isHe ? "התנתק" : "Sign out"}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold"
              >
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>{isHe ? "חנות / משווק מאומת" : "Verified Reseller"}</span>
              </span>
              {!showGuide && (
                <button
                  type="button"
                  onClick={() => setShowGuide(true)}
                  style={{ color: "var(--fg-muted)", borderColor: "var(--border)" }}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>{isHe ? "מדריך מהיר" : "Quick Guide"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Seat Quota Progress Meter */}
          {summary && (
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-control)",
              }}
              className="space-y-2 border p-4"
            >
              <div className="flex items-center justify-between text-[12px]">
                <span style={{ color: "var(--fg-muted)" }}>
                  {isHe ? "מכסת מושבים (Seats)" : "Seat Quota"}
                </span>
                <span style={{ color: "var(--fg)" }} className="font-semibold">
                  {summary.usedSeats} / {summary.reseller.seatQuota}
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "var(--bg-subtle)" }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${seatPct}%`, backgroundColor: "var(--brand)" }}
                />
              </div>
              <div className="text-[11.5px]" style={{ color: "var(--fg-dim)" }}>
                {isHe
                  ? `נותרו ${summary.remainingSeats} מושבים פנויים להקצאה`
                  : `${summary.remainingSeats} seats remaining`}
              </div>
            </div>
          )}

          {/* Managed Customers List — identical to Family Devices list in /dashboard */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span style={{ color: "var(--fg-dim)" }} className="text-[12px] font-semibold">
                {isHe ? "לקוחות מנוהלים" : "Managed Customers"}
              </span>
              <button
                type="button"
                onClick={() => setAddCustomerOpen(true)}
                style={{ color: "var(--brand)" }}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold hover:opacity-80 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isHe ? "הוסף לקוח" : "Add customer"}</span>
              </button>
            </div>

            {households.length === 0 ? (
              <div
                style={{
                  borderColor: "var(--border)",
                  color: "var(--fg-dim)",
                  borderRadius: "var(--radius-control)",
                }}
                className="border border-dashed p-4 text-center text-[12.5px]"
              >
                {isHe ? "עדיין אין לקוחות. לחץ 'הוסף לקוח'." : "No customers yet. Click 'Add customer'."}
              </div>
            ) : (
              <div className="space-y-1.5">
                {households.map((h) => {
                  const active = selectedHousehold?.id === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSelectedHouseholdId(h.id)}
                      style={{
                        backgroundColor: active ? "var(--bg-card)" : "transparent",
                        borderColor: active ? "var(--border-strong)" : "transparent",
                        borderRadius: "var(--radius-control)",
                      }}
                      className="flex w-full items-center justify-between gap-2.5 border px-3.5 py-3 text-start transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{
                            backgroundColor: active ? "var(--brand-soft)" : "var(--bg-subtle)",
                            color: active ? "var(--brand)" : "var(--fg-muted)",
                          }}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        >
                          {h.accountType === "personal" ? (
                            <User className="h-4 w-4" />
                          ) : (
                            <Users className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div
                            style={{ color: "var(--fg)" }}
                            className="truncate text-[13.5px] font-semibold"
                          >
                            {h.name}
                          </div>
                          <div
                            style={{ color: "var(--fg-dim)" }}
                            className="truncate text-[11.5px]"
                          >
                            {h.deviceCount} {isHe ? "מכשירים" : "devices"}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Airy Main Workspace */}
        <div className="min-w-0 space-y-8">
          {/* Dismissible 3-Step B2B Quick-Start Onboarding Guide */}
          {showGuide && (
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-card)",
              }}
              className="border p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
                  >
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 style={{ color: "var(--fg)" }} className="text-[15px] font-semibold">
                      {isHe ? "מדריך מהיר לחנות — 3 צעדים להתקנה ללקוח" : "Shop Quick-Start — 3 Steps to Provision a Customer"}
                    </h2>
                    <p style={{ color: "var(--fg-dim)" }} className="text-[12.5px]">
                      {isHe
                        ? "כל לקוח מבודד לחלוטין ויכול לעבור לשליטה עצמאית בכל עת"
                        : "Every customer is strictly isolated and can detach to direct B2C anytime"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  style={{ color: "var(--fg-dim)" }}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <span>{isHe ? "הסתר" : "Hide"}</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3 text-[12.5px]">
                <div
                  style={{ backgroundColor: "var(--bg-elev)", borderColor: "var(--brand)", borderRadius: "var(--radius-control)" }}
                  className="border p-3.5"
                >
                  <div className="font-semibold" style={{ color: "var(--fg)" }}>
                    {isHe ? "1. החנות מחוברת ✓" : "1. Shop Verified ✓"}
                  </div>
                  <p className="mt-1" style={{ color: "var(--fg-muted)" }}>
                    {isHe ? "מכסת המושבים שלך זמינה ומוכנה להקצאה." : "Your wholesale Seat quota is active and ready."}
                  </p>
                </div>
                <div
                  style={{
                    backgroundColor: "var(--bg-elev)",
                    borderColor: households.length > 0 ? "var(--brand)" : "var(--border)",
                    borderRadius: "var(--radius-control)",
                  }}
                  className="border p-3.5"
                >
                  <div className="font-semibold" style={{ color: "var(--fg)" }}>
                    {isHe ? "2. הקם לקוח חדש" : "2. Create Customer"}
                  </div>
                  <p className="mt-1" style={{ color: "var(--fg-muted)" }}>
                    {isHe ? "לחץ 'הוסף לקוח' בתפריט הצד כדי לפתוח לו חשבון." : "Click 'Add customer' in the sidebar to onboard a walk-in."}
                  </p>
                </div>
                <div
                  style={{
                    backgroundColor: "var(--bg-elev)",
                    borderColor: sessions.length > 0 ? "var(--brand)" : "var(--border)",
                    borderRadius: "var(--radius-control)",
                  }}
                  className="border p-3.5"
                >
                  <div className="font-semibold" style={{ color: "var(--fg)" }}>
                    {isHe ? "3. התקן מכשיר ב-5 דקות" : "3. Provision in 5 Minutes"}
                  </div>
                  <p className="mt-1" style={{ color: "var(--fg-muted)" }}>
                    {isHe ? "בחר Android / iPhone, צור טוקן והפעל Device Owner או Supervised." : "Pick Android/iPhone, generate a token & activate protection."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {selectedHousehold ? (
            <div className="space-y-6">
              {/* Selected Customer Header */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1
                      style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
                      className="text-2xl font-semibold"
                    >
                      {selectedHousehold.name}
                    </h1>
                    <span
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--fg-muted)",
                      }}
                      className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
                    >
                      {selectedHousehold.accountType === "personal"
                        ? isHe
                          ? "אישי / עסקי"
                          : "Personal"
                        : isHe
                          ? "משפחתי"
                          : "Family"}
                    </span>
                  </div>
                  <p style={{ color: "var(--fg-dim)" }} className="mt-1 text-[13.5px]">
                    {selectedHousehold.email} · {selectedHousehold.deviceCount}{" "}
                    {isHe ? "מכשירים מחוברים" : "paired devices"}
                  </p>
                </div>
              </div>

              <ProvisioningPanel
                isHe={isHe}
                household={selectedHousehold}
                sessions={sessions}
                onCreated={loadSummary}
              />
            </div>
          ) : (
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-card)",
              }}
              className="flex flex-col items-center justify-center border py-16 px-6 text-center"
            >
              <Users className="h-10 w-10 mb-3" style={{ color: "var(--brand)" }} />
              <h2 style={{ color: "var(--fg)" }} className="text-lg font-semibold">
                {isHe ? "בוא נקים את הלקוח הראשון שלך" : "Let's onboard your first customer"}
              </h2>
              <p
                style={{ color: "var(--fg-muted)" }}
                className="mt-1.5 max-w-md text-[13.5px] leading-relaxed"
              >
                {isHe
                  ? "צור חשבון לקוח חדש בתוך שניות, ולאחר מכן הפעל לו אנדרואיד עסקי כשר או אייפון Supervised ישירות מהאשף."
                  : "Create a managed Household in seconds, then provision Android Device Owner or Supervised iPhone directly from the wizard."}
              </p>
              <button
                type="button"
                onClick={() => setAddCustomerOpen(true)}
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-[14px] font-semibold hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{isHe ? "הוסף לקוח ראשון" : "Add First Customer"}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Clean Modal for Adding a New Managed Customer — matches /dashboard Add Device Modal */}
      <Modal
        open={addCustomerOpen}
        onClose={() => setAddCustomerOpen(false)}
        title={isHe ? "הקמת לקוח חדש" : "New Managed Customer"}
        dir={dir}
      >
        <p className="mb-4 text-[13.5px]" style={{ color: "var(--fg-muted)" }}>
          {isHe
            ? "הלקוח יקבל חשבון שומר+ פרטי ויוכל להתחבר לניהול המכשירים שלו."
            : "Creates a dedicated Household under your shop with full customer privacy."}
        </p>
        <form onSubmit={handleCreateHousehold} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium" style={{ color: "var(--fg-muted)" }}>
              {isHe ? "שם הלקוח / משפחה" : "Customer / Family Name"}
            </label>
            <input
              required
              dir={dir}
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder={isHe ? "למשל: דוד לוי — עסקי" : "e.g. David Levi — Business"}
              className="shomer-input w-full px-4 py-3 text-start text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium" style={{ color: "var(--fg-muted)" }}>
              {isHe ? "אימייל הלקוח" : "Customer Email"}
            </label>
            <input
              required
              type="email"
              dir={dir}
              value={custEmail}
              onChange={(e) => setCustEmail(e.target.value)}
              placeholder="customer@example.com"
              className="shomer-input w-full px-4 py-3 text-start text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium" style={{ color: "var(--fg-muted)" }}>
              {isHe ? "סיסמה ראשונית ללקוח" : "Initial Password"}
            </label>
            <input
              required
              type="password"
              minLength={6}
              dir={dir}
              value={custPassword}
              onChange={(e) => setCustPassword(e.target.value)}
              placeholder={isHe ? "לפחות 6 תווים" : "Minimum 6 characters"}
              className="shomer-input w-full px-4 py-3 text-start text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium" style={{ color: "var(--fg-muted)" }}>
              {isHe ? "סוג חשבון" : "Account Type"}
            </label>
            <div
              className="grid grid-cols-2 gap-1.5 rounded-xl p-1"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              <button
                type="button"
                onClick={() => setCustType("personal")}
                className="rounded-lg py-2 text-[13px] font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: custType === "personal" ? "var(--bg-elev)" : "transparent",
                  color: custType === "personal" ? "var(--fg)" : "var(--fg-muted)",
                }}
              >
                {isHe ? "אישי / עסקי" : "Personal"}
              </button>
              <button
                type="button"
                onClick={() => setCustType("family")}
                className="rounded-lg py-2 text-[13px] font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: custType === "family" ? "var(--bg-elev)" : "transparent",
                  color: custType === "family" ? "var(--fg)" : "var(--fg-muted)",
                }}
              >
                {isHe ? "משפחתי" : "Family"}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAddCustomerOpen(false)}
              style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
              className="rounded-full border px-4 py-2 text-[13px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {isHe ? "ביטול" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={creating}
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
                borderRadius: "var(--radius-btn)",
              }}
              className="px-5 py-2 text-[13.5px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {creating ? (isHe ? "יוצר..." : "Creating...") : isHe ? "הקם לקוח" : "Create Customer"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
