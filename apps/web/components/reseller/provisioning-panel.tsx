"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Info,
  Laptop,
  QrCode,
  Shield,
  Smartphone,
} from "lucide-react";
import { ProvisioningWizardModal } from "./provisioning-wizard-modal";
import {
  ANDROID_APK_CHECKSUM_BASE64URL,
  ANDROID_APK_URL,
} from "@/lib/downloads";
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
  const [wizardOpen, setWizardOpen] = useState(false);

  const householdSessions = sessions.filter((s) => s.householdId === household.id);
  const liveSession = createdResult
    ? sessions.find((s) => s.id === createdResult.session.id) ?? createdResult.session
    : null;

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
      setWizardOpen(true);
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
            apkDownloadUrl: ANDROID_APK_URL,
            apkChecksumSha256: ANDROID_APK_CHECKSUM_BASE64URL,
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
      {/* Sleek Underline Tabs — horizontal scroll safe on 390px mobile */}
      <div
        className="flex items-center gap-6 overflow-x-auto"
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
          className="whitespace-nowrap pb-3 text-[14px] font-semibold transition-colors cursor-pointer"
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
          className="whitespace-nowrap pb-3 text-[14px] font-semibold transition-colors cursor-pointer"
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
              className="grid grid-cols-1 gap-1.5 rounded-xl p-1 sm:grid-cols-3"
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

          {createdResult && liveSession && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 border px-5 py-4"
              style={{
                borderColor: "var(--brand)",
                backgroundColor: "var(--brand-soft)",
                borderRadius: "var(--radius-control)",
              }}
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0" style={{ color: "var(--brand)" }} />
                <div className="text-[13.5px]">
                  <span className="font-semibold" style={{ color: "var(--fg)" }}>
                    {isHe
                      ? `אשף התקנה פעיל עבור ${liveSession.deviceName}`
                      : `Active Setup Session for ${liveSession.deviceName}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[12.5px] font-semibold hover:opacity-90 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{isHe ? "פתח חלון סריקת QR" : "Open QR Wizard"}</span>
              </button>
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
                      {(() => {
                        const plat = PLATFORM_CARDS.find((c) => c.id === s.platform);
                        const prof = PROTECTION_PROFILES.find((p) => p.id === s.profilePreset);
                        const platLabel = plat ? (isHe ? plat.labelHe : plat.labelEn) : s.platform;
                        const profLabel = prof ? (isHe ? prof.labelHe : prof.labelEn) : s.profilePreset;
                        return `${platLabel} · ${profLabel}`;
                      })()}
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

      <ProvisioningWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        isHe={isHe}
        session={liveSession}
        rawToken={createdResult?.rawToken ?? ""}
        qrValue={
          qrPayloadJson ??
          `${typeof window !== "undefined" ? window.location.origin : "https://shomer-plus.onrender.com"}/dashboard?enroll=${encodeURIComponent(createdResult?.rawToken ?? "")}`
        }
        adbCommand={adbCommand}
        qrPayloadJson={qrPayloadJson}
        onRefreshStatus={onCreated}
      />
    </div>
  );
}
