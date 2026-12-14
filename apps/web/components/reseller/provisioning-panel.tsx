"use client";

import React, { useState } from "react";
import { Check, Copy, Info, QrCode, Smartphone, Terminal } from "lucide-react";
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
  households: Array<{ id: string; name: string; email: string }>;
  sessions: ProvisioningSessionDto[];
  onCreated: () => Promise<void>;
}

export function ProvisioningPanel({
  isHe,
  households,
  sessions,
  onCreated,
}: ProvisioningPanelProps) {
  const [householdId, setHouseholdId] = useState(households[0]?.id ?? "");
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

  const selectedHouseholdId =
    householdId && households.some((h) => h.id === householdId)
      ? householdId
      : (households[0]?.id ?? "");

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
    if (!selectedHouseholdId) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/reseller/provisioning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdId: selectedHouseholdId,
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
        setError(data.error ?? (isHe ? "יצירת סשן התקנה נכשלה" : "Failed to create provisioning session"));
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
    <div className="rounded-2xl border p-5 space-y-5" style={{ borderColor: "var(--border)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-emerald-500" />
          <h2 className="font-semibold">
            {isHe ? "אשף התקנת מכשיר ללקוח (Provisioning)" : "Guided Device Provisioning Wizard"}
          </h2>
        </div>
        <span className="text-xs opacity-70">
          {isHe
            ? "Android Device Owner · iPhone Supervised · Windows"
            : "Android Device Owner · iPhone Supervised · Windows"}
        </span>
      </div>

      {households.length === 0 ? (
        <p className="text-sm opacity-70">
          {isHe
            ? "צור קודם לקוח (Household) למעלה כדי להתחיל סשן התקנת מכשיר."
            : "Create a managed Household first to start a Provisioning Session."}
        </p>
      ) : (
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={selectedHouseholdId}
            onChange={(e) => setHouseholdId(e.target.value)}
            className="rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            {households.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.email})
              </option>
            ))}
          </select>

          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as ProvisioningPlatform)}
            className="rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            <option value="android_device_owner">
              {isHe ? "Android — Device Owner (עסקי כשר)" : "Android — Device Owner"}
            </option>
            <option value="ios_supervised">
              {isHe ? "iPhone — Supervised Mode (MDM)" : "iPhone — Supervised Mode (MDM)"}
            </option>
            <option value="windows">{isHe ? "Windows — הגנת DNS מקומית" : "Windows — Local DNS"}</option>
          </select>

          <select
            value={profilePreset}
            onChange={(e) => setProfilePreset(e.target.value as ProtectionProfileId)}
            className="rounded-lg border bg-transparent px-3 py-2 text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            {PROTECTION_PROFILES.filter((p) => p.id !== "custom").map((p) => (
              <option key={p.id} value={p.id}>
                {isHe ? p.labelHe : p.labelEn}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder={isHe ? "שם מכשיר (אופציונלי)" : "Device name (optional)"}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
              style={{ borderColor: "var(--border)" }}
            />
            <button
              type="submit"
              disabled={submitting}
              className="shrink-0 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? "..." : isHe ? "צור סשן" : "Start"}
            </button>
          </div>
        </form>
      )}

      {platform === "ios_supervised" && (
        <div
          className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed"
          style={{
            borderColor: "rgba(16, 185, 129, 0.35)",
            background: "rgba(16, 185, 129, 0.08)",
          }}
        >
          <Info className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
          <p>{isHe ? IOS_WHATSAPP_SANDBOX_DISCLOSURE.he : IOS_WHATSAPP_SANDBOX_DISCLOSURE.en}</p>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3.5 py-2 text-sm text-red-400">
          {error}
        </div>
      )}

      {createdResult && (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ borderColor: "#10b981", background: "rgba(16, 185, 129, 0.06)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-emerald-500">
              {isHe ? "טוקן התקנה חד-פעמי מוכן (תקף ל-30 דקות):" : "One-time Provisioning Token ready (valid 30m):"}
            </span>
            <button
              type="button"
              onClick={() => copyText("token", createdResult.rawToken)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
              style={{ borderColor: "var(--border)" }}
            >
              {copiedKey === "token" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === "token" ? (isHe ? "הועתק" : "Copied") : (isHe ? "העתק טוקן" : "Copy Token")}
            </button>
          </div>
          <code className="block break-all rounded-lg bg-black/20 px-3 py-2 text-xs font-mono">
            {createdResult.rawToken}
          </code>

          {createdResult.session.platform === "android_device_owner" && (
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Terminal className="h-3.5 w-3.5 text-emerald-500" />
                  {isHe ? "פקודת USB ADB ל-Device Owner:" : "USB ADB Device Owner Command:"}
                </span>
                <button
                  type="button"
                  onClick={() => copyText("adb", adbCommand)}
                  className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs"
                  style={{ borderColor: "var(--border)" }}
                >
                  {copiedKey === "adb" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {isHe ? "העתק" : "Copy"}
                </button>
              </div>
              <code className="block overflow-x-auto rounded-lg bg-black/20 px-3 py-2 text-xs font-mono">
                {adbCommand}
              </code>

              {qrPayloadJson && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                      <QrCode className="h-3.5 w-3.5 text-emerald-500" />
                      {isHe ? "מטען QR ל-Android Enterprise:" : "Android Enterprise QR Payload:"}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText("qr", qrPayloadJson)}
                      className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs"
                      style={{ borderColor: "var(--border)" }}
                    >
                      {copiedKey === "qr" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {isHe ? "העתק JSON" : "Copy JSON"}
                    </button>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-black/20 p-2.5 text-[11px] font-mono">
                    {qrPayloadJson}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {sessions.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="text-xs font-semibold opacity-70">
            {isHe ? "סשנים אחרונים" : "Recent Provisioning Sessions"}
          </div>
          <div className="divide-y text-xs" style={{ borderColor: "var(--border)" }}>
            {sessions.slice(0, 6).map((s) => (
              <div key={s.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium">{s.deviceName}</span>
                  <span className="opacity-70"> · {s.platform} · {s.profilePreset}</span>
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    background:
                      s.status === "enrolled"
                        ? "rgba(16,185,129,0.16)"
                        : s.status === "expired"
                          ? "rgba(239,68,68,0.14)"
                          : "rgba(234,179,8,0.16)",
                  }}
                >
                  {s.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
