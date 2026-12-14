"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, LogOut, Plus, ShieldCheck, Users } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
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
    return (
      <div className="mx-auto max-w-md px-6 py-14" dir={dir}>
        <div
          className="rounded-2xl border p-6 space-y-5"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-emerald-500" />
            <h1 className="text-xl font-bold">
              {isHe ? "פורטל משווקים וחנויות (B2B)" : "Reseller & Shop Portal (B2B)"}
            </h1>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className="flex-1 rounded-lg border py-2 text-sm font-medium"
              style={{
                borderColor: authMode === "login" ? "#10b981" : "var(--border)",
                background: authMode === "login" ? "rgba(16,185,129,0.12)" : "transparent",
              }}
            >
              {isHe ? "כניסה" : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("register")}
              className="flex-1 rounded-lg border py-2 text-sm font-medium"
              style={{
                borderColor: authMode === "register" ? "#10b981" : "var(--border)",
                background: authMode === "register" ? "rgba(16,185,129,0.12)" : "transparent",
              }}
            >
              {isHe ? "פתיחת חנות חדשה" : "Register Shop"}
            </button>
          </div>

          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-sm text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === "register" && (
              <>
                <input
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder={isHe ? "שם החנות / מוסד" : "Shop / Institution Name"}
                  className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
                  style={{ borderColor: "var(--border)" }}
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder={isHe ? "אימייל ליצירת קשר (אופציונלי)" : "Contact Email (optional)"}
                  className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
                  style={{ borderColor: "var(--border)" }}
                />
              </>
            )}
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isHe ? "אימייל מנהל" : "Admin Email"}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
              style={{ borderColor: "var(--border)" }}
            />
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isHe ? "סיסמה (מינימום 8 תווים)" : "Password (min 8 chars)"}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
              style={{ borderColor: "var(--border)" }}
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 transition"
            >
              {authMode === "register"
                ? isHe
                  ? "צור חשבון משווק"
                  : "Create Reseller Account"
                : isHe
                  ? "התחבר לפורטל"
                  : "Sign In"}
            </button>
          </form>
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
