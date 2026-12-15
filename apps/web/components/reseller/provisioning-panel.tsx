"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Info,
  Laptop,
  QrCode,
  Shield,
  Smartphone,
  Terminal,
} from "lucide-react";
import { QrCodeCard } from "@/components/ui/qr-code";
import {
  buildAndroidAdbDeviceOwnerCommand,
  buildAndroidDeviceOwnerQrPayload,
} from "@/lib/domain/android-provisioning";
import { IOS_WHATSAPP_SANDBOX_DISCLOSURE } from "@/lib/domain/ios-mdm";
import {
  PROTECTION_PROFILES,
  type ProtectionProfileId,
} from "@/lib/domain/protection-profiles";
import type { ProvisioningPlatform } from "@/lib/domain/provisioning";

export interface ProvisioningSessionDto {
  id: string;
  householdId: string;
  deviceName: string;
  platform: ProvisioningPlatform;
  enforcementMode: string;
  profilePreset: ProtectionProfileId;
  status: "pending" | "enrolled" | "expired";
  expiresAt: string;
  createdAt: string;
}

interface ProvisioningPanelProps {
  isHe: boolean;
  household: { id: string; name: string; email: string };
  sessions: ProvisioningSessionDto[];
  onCreated: () => Promise<void>;
}

const PLATFORM_CARDS: Array<{
  id: ProvisioningPlatform;
  labelHe: string;
  labelEn: string;
  subHe: string;
  subEn: string;
  icon: typeof Smartphone;
}> = [
  {
    id: "android_device_owner",
    labelHe: "Android — Device Owner",
    labelEn: "Android — Device Owner",
    subHe: "הסתרת Play Store, חסימת הסרה וערוצי וואטסאפ (בנקים וביט עובדים)",
    subEn: "Hide Play Store, block uninstall & WhatsApp Channels (Play Integrity intact)",
    icon: Smartphone,
  },
  {
    id: "ios_supervised",
    labelHe: "iPhone — Supervised Mode",
    labelEn: "iPhone — Supervised Mode",
    subHe: "פרופיל בלתי ניתן להסרה, הסתרת App Store ורשימת אפליקציות מאושרות",
    subEn: "Non-removable profile, hide App Store & strict app allowlist via MDM",
    icon: Shield,
  },
  {
    id: "windows",
    labelHe: "Windows — הגנת DNS מקומית",
    labelEn: "Windows — On-Device DNS",
    subHe: "645K+ דומיינים מקוד פתוח עם חוזה Anti-Lockout וכפתור איפוס חירום",
    subEn: "645K+ open-source domains with Anti-Lockout Contract & Emergency Reset",
    icon: Laptop,
  },
];

export function ProvisioningPanel({
  isHe,
  household,
  sessions,
  onCreated,
}: ProvisioningPanelProps) {
  const [tab, setTab] = useState<"create" | "history">("create");
  const [platform, setPlatform] = useState<ProvisioningPlatform>("android_device_owner");
  const [profilePreset, setProfilePreset] = useState<ProtectionProfileId>("kosher_business");
  const [deviceName, setDeviceName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    rawToken: string;
    session: ProvisioningSessionDto;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const householdSessions = sessions.filter((s) => s.householdId === household.id);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/reseller/provisioning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdId: household.id,
          platform,
          profilePreset,
          deviceName: deviceName.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        rawToken?: string;
        session?: ProvisioningSessionDto;
      };
      if (!res.ok || !data.rawToken || !data.session) {
        setError(
          data.error ??
            (isHe ? "יצירת סשן התקנה נכשלה" : "Failed to create provisioning session")
        );
        return;
      }
      setCreatedResult({ rawToken: data.rawToken, session: data.session });
      setDeviceName("");
      await onCreated();
    } finally {
      setSubmitting(false);
    }
  };

  const adbCommand = buildAndroidAdbDeviceOwnerCommand();
  const qrPayloadJson =
    createdResult && createdResult.session.platform === "android_device_owner"
      ? JSON.stringify(
          buildAndroidDeviceOwnerQrPayload({
            apkDownloadUrl:
              "https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-release.apk",
            apkChecksumSha256: "REPLACE_WITH_RELEASE_SHA256",
            serverUrl:
              typeof window !== "undefined"
                ? window.location.origin
                : "https://shomer-plus.onrender.com",
            provisioningToken: createdResult.rawToken,
          }),
          null,
          2
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Sleek Underline Tabs — matches device-editor.tsx */}
      <div
        className="flex items-center gap-6"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <button
          type="button"
          onClick={() => setTab("create")}
          style={{
            color: tab === "create" ? "var(--fg)" : "var(--fg-dim)",
            borderBottom:
              tab === "create" ? "2px solid var(--brand)" : "2px solid transparent",
          }}
          className="pb-3 text-[14px] font-semibold transition-colors cursor-pointer"
        >
          {isHe ? "התקנת מכשיר חדש" : "Provision New Device"}
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          style={{
            color: tab === "history" ? "var(--fg)" : "var(--fg-dim)",
            borderBottom:
              tab === "history" ? "2px solid var(--brand)" : "2px solid transparent",
          }}
          className="pb-3 text-[14px] font-semibold transition-colors cursor-pointer"
        >
          {isHe
            ? `סשנים אחרונים (${householdSessions.length})`
            : `Recent Sessions (${householdSessions.length})`}
        </button>
      </div>

      {tab === "create" ? (
        <form onSubmit={handleCreate} className="space-y-6">
          {/* Step 1: Clean Platform Cards (no cramped select dropdowns) */}
          <div data-tour="reseller-platforms" className="space-y-2.5">
            <label
              className="block text-[13px] font-semibold"
              style={{ color: "var(--fg)" }}
            >
              {isHe ? "1. בחר סוג מכשיר" : "1. Choose Device Platform"}
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              {PLATFORM_CARDS.map((card) => {
                const Icon = card.icon;
                const active = platform === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setPlatform(card.id)}
                    style={{
                      backgroundColor: active ? "var(--brand-soft)" : "var(--bg-card)",
                      borderColor: active ? "var(--brand)" : "var(--border)",
                      borderRadius: "var(--radius-control)",
                    }}
                    className="flex flex-col items-start gap-2 border p-4 text-start transition-all cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <Icon
                        className="h-4 w-4"
                        style={{ color: active ? "var(--brand)" : "var(--fg-muted)" }}
                      />
                      {active && (
                        <Check
                          className="h-4 w-4"
                          style={{ color: "var(--brand)" }}
                        />
                      )}
                    </div>
                    <div
                      className="text-[13.5px] font-semibold"
                      style={{ color: "var(--fg)" }}
                    >
                      {isHe ? card.labelHe : card.labelEn}
                    </div>
                    <p
                      className="text-[12px] leading-relaxed"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {isHe ? card.subHe : card.subEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {platform === "ios_supervised" && (
            <div
              className="flex items-start gap-2.5 rounded-xl border p-4 text-[13px] leading-relaxed"
              style={{
                borderColor: "var(--brand)",
                backgroundColor: "var(--brand-soft)",
                color: "var(--fg)",
              }}
            >
              <Info
                className="h-4 w-4 shrink-0 mt-0.5"
                style={{ color: "var(--brand)" }}
              />
              <p>
                {isHe
                  ? IOS_WHATSAPP_SANDBOX_DISCLOSURE.he
                  : IOS_WHATSAPP_SANDBOX_DISCLOSURE.en}
              </p>
            </div>
          )}

          {/* Step 2: Protection Profile Segmented Strip */}
          <div className="space-y-2.5">
            <label
              className="block text-[13px] font-semibold"
              style={{ color: "var(--fg)" }}
            >
              {isHe ? "2. בחר פרופיל הגנה ראשוני" : "2. Choose Initial Protection Profile"}
            </label>
            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl p-1"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              {PROTECTION_PROFILES.filter((p) => p.id !== "custom").map((p) => {
                const active = profilePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProfilePreset(p.id)}
                    className="flex items-center justify-center gap-1.5 rounded-lg py-2.5 px-3 text-[13px] font-medium transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? "var(--bg-elev)" : "transparent",
                      color: active ? "var(--fg)" : "var(--fg-muted)",
                      border: active
                        ? "1px solid var(--border-strong)"
                        : "1px solid transparent",
                      boxShadow: active ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
                    }}
                  >
                    {active && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: "var(--brand)" }}
                      />
                    )}
                    <span>{isHe ? p.labelHe : p.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Device Name & Monochrome Primary CTA */}
          <div data-tour="reseller-create-session" className="space-y-2.5">
            <label
              className="block text-[13px] font-semibold"
              style={{ color: "var(--fg)" }}
            >
              {isHe ? "3. שם המכשיר ויצירת סשן" : "3. Device Label & Create Session"}
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder={
                  isHe
                    ? "למשל: Galaxy S26 — טלפון עבודה"
                    : "e.g. Galaxy S26 — Work Phone"
                }
                className="shomer-input flex-1 px-4 py-3 text-start text-[14px]"
              />
              <button
                type="submit"
                disabled={submitting}
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="shrink-0 px-6 py-3 text-[14px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? isHe
                    ? "יוצר סשן..."
                    : "Creating..."
                  : isHe
                    ? "צור סשן התקנה"
                    : "Create Provisioning Session"}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13.5px] text-red-400">
              {error}
            </div>
          )}

          {createdResult && (
            <div
              className="space-y-5 border p-6"
              style={{
                borderColor: "var(--brand)",
                backgroundColor: "var(--bg-card)",
                borderRadius: "var(--radius-card)",
              }}
            >
              {/* Clean Friendly Success Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                  >
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h3 className="text-[15.5px] font-semibold" style={{ color: "var(--fg)" }}>
                      {createdResult.session.platform === "windows"
                        ? isHe
                          ? "ההתקנה למחשב מוכנה!"
                          : "Windows Setup Ready!"
                        : isHe
                          ? "מוכן לסריקה עם הטלפון החדש!"
                          : "Ready to Scan with the Phone!"}
                    </h3>
                    <p className="text-[12.5px]" style={{ color: "var(--fg-dim)" }}>
                      {isHe
                        ? `קישור מאובטח עבור ${createdResult.session.deviceName} · תקף ל-30 דקות`
                        : `Secure one-time link for ${createdResult.session.deviceName} · valid 30 minutes`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => copyText("token", createdResult.rawToken)}
                  style={{
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                    backgroundColor: "var(--bg-elev)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {copiedKey === "token" ? (
                    <Check className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedKey === "token"
                      ? isHe
                        ? "קוד החיבור הועתק ✓"
                        : "Code Copied ✓"
                      : isHe
                        ? "העתק קוד חיבור מהיר"
                        : "Copy Quick Setup Code"}
                  </span>
                </button>
              </div>

              {/* Intuitive Visual QR + 3 Simple Human Steps (Zero Jargon!) */}
              <div
                className="grid items-center gap-6 rounded-2xl border p-5 sm:grid-cols-[auto_1fr]"
                style={{
                  backgroundColor: "var(--bg-elev)",
                  borderColor: "var(--border)",
                }}
              >
                {createdResult.session.platform !== "windows" && (
                  <QrCodeCard
                    value={
                      qrPayloadJson ??
                      `${typeof window !== "undefined" ? window.location.origin : "https://shomer-plus.onrender.com"}/dashboard?enroll=${encodeURIComponent(createdResult.rawToken)}`
                    }
                    size={190}
                    caption={isHe ? "סרוק עם מצלמת הטלפון" : "Scan with phone camera"}
                  />
                )}

                <div className="space-y-3.5">
                  <div className="text-[13px] font-semibold" style={{ color: "var(--brand)" }}>
                    {isHe ? "3 צעדים פשוטים — בלי שום ידע טכני:" : "3 Simple Steps — Zero Technical Skills Needed:"}
                  </div>
                  <ol className="space-y-2.5 text-[13.5px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                    {createdResult.session.platform === "android_device_owner" ? (
                      <>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            1
                          </span>
                          <span>
                            {isHe
                              ? "הדלק את הטלפון החדש (לאחר איפוס) ובמסך 'ברוכים הבאים' הקש 6 פעמים על המסך."
                              : "Turn on the new/reset phone and tap 6 times on the Welcome screen."}
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            2
                          </span>
                          <span>
                            {isHe
                              ? "כוון את המצלמה אל קוד ה-QR שמופיע כאן והתחבר ל-Wi-Fi."
                              : "Point the camera at this QR code and connect to Wi-Fi."}
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            3
                          </span>
                          <span>
                            {isHe
                              ? "המתן כ-2 דקות — אפליקציית שומר+ תותקן ותנעל את המכשיר אוטומטית על הפרופיל שבחרת."
                              : "Wait ~2 minutes — Shomer+ installs and activates your chosen protection profile automatically."}
                          </span>
                        </li>
                      </>
                    ) : createdResult.session.platform === "ios_supervised" ? (
                      <>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            1
                          </span>
                          <span>
                            {isHe
                              ? "סרוק את קוד ה-QR עם מצלמת האייפון של הלקוח."
                              : "Scan the QR code with the customer's iPhone camera."}
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            2
                          </span>
                          <span>
                            {isHe
                              ? "אשר את הורדת פרופיל ההגנה בהגדרות האייפון (כללי ← VPN וניהול מכשירים)."
                              : "Approve the protection profile in iPhone Settings (General → VPN & Device Management)."}
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            3
                          </span>
                          <span>
                            {isHe
                              ? "האייפון יסתנכרן אוטומטית לחשבון הלקוח ויישאר מוגן באופן מלא."
                              : "The iPhone syncs automatically to the customer's account and stays protected."}
                          </span>
                        </li>
                      </>
                    ) : (
                      <>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            1
                          </span>
                          <span>
                            {isHe
                              ? "הורד והרץ את מתקין שומר+ על מחשב ה-Windows של הלקוח."
                              : "Download and run the Shomer+ installer on the customer's Windows PC."}
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            2
                          </span>
                          <span>
                            {isHe
                              ? "לחץ 'העתק קוד חיבור מהיר' למעלה והדבק אותו במסך הפתיחה של האפליקציה."
                              : "Click 'Copy Quick Setup Code' above and paste it into the app."}
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                          >
                            3
                          </span>
                          <span>
                            {isHe
                              ? "ההגנה מופעלת מיד עם כפתור איפוס חירום מובנה לשקט נפשי מלא."
                              : "Protection activates immediately with a built-in Emergency Reset button."}
                          </span>
                        </li>
                      </>
                    )}
                  </ol>

                  {createdResult.session.platform === "windows" && (
                    <a
                      href="/downloads/ShomerSetup.exe"
                      download
                      style={{
                        backgroundColor: "var(--inv-bg)",
                        color: "var(--inv-fg)",
                        borderRadius: "var(--radius-btn)",
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold transition-opacity hover:opacity-90"
                    >
                      <Download className="h-4 w-4" />
                      <span>{isHe ? "הורד מתקין ל-Windows (.exe)" : "Download Windows Installer (.exe)"}</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Collapsed Technical Details — Hidden by default for non-technical users */}
              <div style={{ borderTop: "1px solid var(--border)" }} className="pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  style={{ color: "var(--fg-dim)" }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors hover:text-[var(--fg)] cursor-pointer"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
                  />
                  <span>
                    {isHe
                      ? "אפשרויות מתקדמות לטכנאים (כבל USB / קוד JSON)"
                      : "Advanced technician options (USB ADB / raw JSON)"}
                  </span>
                </button>

                {showAdvanced && (
                  <div className="mt-3 space-y-3">
                    {createdResult.session.platform === "android_device_owner" && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 text-[12px] font-medium"
                            style={{ color: "var(--fg-muted)" }}
                          >
                            <Terminal className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
                            {isHe ? "פקודת USB ADB (למכשיר קיים ללא איפוס):" : "USB ADB Command (existing device):"}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText("adb", adbCommand)}
                            style={{ borderColor: "var(--border)", color: "var(--fg)" }}
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            {copiedKey === "adb" ? (
                              <Check className="h-3 w-3" style={{ color: "var(--brand)" }} />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {isHe ? "העתק" : "Copy"}
                          </button>
                        </div>
                        <code
                          dir="ltr"
                          style={{ backgroundColor: "var(--bg-elev)", color: "var(--fg)" }}
                          className="block overflow-x-auto rounded-lg border px-3.5 py-2.5 text-[11.5px] font-mono"
                        >
                          {adbCommand}
                        </code>
                      </>
                    )}

                    {qrPayloadJson && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 text-[12px] font-medium"
                            style={{ color: "var(--fg-muted)" }}
                          >
                            <QrCode className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
                            {isHe ? "מטען QR גולמי (JSON):" : "Raw QR Payload (JSON):"}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText("qr", qrPayloadJson)}
                            style={{ borderColor: "var(--border)", color: "var(--fg)" }}
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            {copiedKey === "qr" ? (
                              <Check className="h-3 w-3" style={{ color: "var(--brand)" }} />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {isHe ? "העתק JSON" : "Copy JSON"}
                          </button>
                        </div>
                        <pre
                          dir="ltr"
                          style={{ backgroundColor: "var(--bg-elev)", color: "var(--fg-muted)" }}
                          className="max-h-40 overflow-auto rounded-lg border p-3 text-[11px] font-mono"
                        >
                          {qrPayloadJson}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </form>
      ) : (
        <div className="space-y-2">
          {householdSessions.length === 0 ? (
            <p className="py-6 text-[13.5px]" style={{ color: "var(--fg-dim)" }}>
              {isHe
                ? "עדיין לא נוצרו סשני התקנה עבור לקוח זה."
                : "No provisioning sessions created for this customer yet."}
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {householdSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div>
                    <div className="text-[14px] font-medium" style={{ color: "var(--fg)" }}>
                      {s.deviceName}
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--fg-dim)" }}>
                      {s.platform} · {s.profilePreset}
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-1 text-[11.5px] font-semibold"
                    style={{
                      backgroundColor:
                        s.status === "enrolled"
                          ? "var(--brand-soft)"
                          : s.status === "expired"
                            ? "rgba(239,68,68,0.14)"
                            : "var(--bg-subtle)",
                      color:
                        s.status === "enrolled"
                          ? "var(--brand)"
                          : s.status === "expired"
                            ? "#f87171"
                            : "var(--fg-muted)",
                    }}
                  >
                    {s.status === "enrolled"
                      ? isHe
                        ? "הותקן וחובר"
                        : "Enrolled"
                      : s.status === "expired"
                        ? isHe
                          ? "פג תוקף"
                          : "Expired"
                        : isHe
                          ? "ממתין להתקנה"
                          : "Pending"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
