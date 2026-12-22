"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  Bell,
  Check,
  Compass,
  Copy,
  LogOut,
  Plus,
  User,
  Users,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { PlatformBrandIcon } from "@/components/brand-icons";
import { Modal } from "@/components/ui/modal";
import { CustomSelect, type SelectOption } from "@/components/ui/select";
import { AuthGate } from "./auth-gate";
import { DeviceEditor } from "./device-editor";
import { SpotlightTour, type SpotlightStep } from "@/components/ui/spotlight-tour";
import type {
  AccountType,
  DevicePlatform,
  GuardianRequestDto,
  PublicDevice,
  PublicFamily,
} from "./types";

const SYNC_FRESH_MS = 10 * 60 * 1000;
const DASHBOARD_TOUR_STORAGE_KEY = "shomer_dashboard_tour_v1";

const DASHBOARD_TOUR_STEPS: SpotlightStep[] = [
  {
    selector: '[data-tour="account-switcher"]',
    titleHe: "1. סוג החשבון שלך (אישי או משפחתי)",
    titleEn: "1. Your Account Mode (Personal or Family)",
    bodyHe:
      "מכאן עוברים בלחיצה בין חשבון אישי (למכשירים שלך) לחשבון משפחתי (לניהול כל מכשירי הבית והילדים) — בלי לאבד אף הגדרה.",
    bodyEn:
      "Switch anytime between Personal mode (your own devices) and Family mode (managing everyone's devices at home) without losing any settings.",
  },
  {
    selector: '[data-tour="add-device"]',
    titleHe: "2. חיבור מכשיר חדש",
    titleEn: "2. Pair a New Device",
    bodyHe:
      "לחץ כאן כדי להוסיף אייפון, אנדרואיד, Windows, Mac או Linux. תקבל קוד חיבור מהיר או הורדת פרופיל להפעלה מיידית.",
    bodyEn:
      "Click here to add an iPhone, Android, Windows, Mac, or Linux device. You'll get a quick pairing code or direct profile download.",
  },
  {
    selector: '[data-tour="device-tabs"]',
    titleHe: "3. ניווט בין רמת הגנה, אפליקציות ונעילה",
    titleEn: "3. Protection, Apps & Lock Tabs",
    bodyHe:
      "בחר אם לכוון את רמת הסינון הכללית, לאשר או לחסום אפליקציות ספציפיות (כמו WhatsApp, Waze ובנקים), או לנעול שינויים עם קוד שותף (Guardian PIN).",
    bodyEn:
      "Switch between Protection Levels, individual App allowlists (WhatsApp, Waze, Banking), and Guardian PIN / Time-Delay tamper protection.",
  },
  {
    selector: '[data-tour="profile-bar"]',
    titleHe: "4. פרופיל הגנה בלחיצה אחת + KosherTube",
    titleEn: "4. One-Click Protection Profiles & KosherTube",
    bodyHe:
      "בחר פרופיל מוכן כמו 'עסקי כשר' (גוגל ללא תמונות, ללא ערוצי וואטסאפ וללא יוטיוב) והפעל את KosherTube בלבד בלחיצת מתג.",
    bodyEn:
      "Apply ready-made presets like Kosher Business (Google No-Images, WhatsApp Channels blocked, YouTube blocked) and optionally allow KosherTube only.",
  },
  {
    selector: '[data-tour="save-policy"]',
    titleHe: "5. שמירה וסנכרון מיידי למכשיר",
    titleEn: "5. Save & Sync Instantly",
    bodyHe:
      "כל שינוי שתשמור כאן מסתנכרן אוטומטית למכשיר ונשמר מקומית — כך שההגנה ממשיכה לעבוד גם ללא אינטרנט.",
    bodyEn:
      "Every change you save syncs automatically to the device and stays cached locally — so protection never drops even offline.",
  },
];

function isRecentlySynced(lastSyncedAt: string | null, nowMs: number): boolean {
  if (!lastSyncedAt || nowMs === 0) return false;
  const ts = Date.parse(lastSyncedAt);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= SYNC_FRESH_MS;
}

export type DashboardSection = "protection" | "apps" | "schedules" | "analytics" | "lock";

function sectionFromPathname(pathname: string): DashboardSection {
  if (pathname.startsWith("/dashboard/apps")) return "apps";
  if (pathname.startsWith("/dashboard/schedules")) return "schedules";
  if (pathname.startsWith("/dashboard/analytics")) return "analytics";
  if (pathname.startsWith("/dashboard/lock")) return "lock";
  return "protection";
}

export function DashboardClient() {
  const pathname = usePathname() ?? "/dashboard";
  const activeSection = sectionFromPathname(pathname);
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";

  const [loading, setLoading] = useState(true);
  const [family, setFamily] = useState<PublicFamily | null>(null);
  const [devices, setDevices] = useState<PublicDevice[]>([]);
  const [tourOpen, setTourOpen] = useState(false);
  const [requests, setRequests] = useState<GuardianRequestDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPlatform, setNewPlatform] = useState<DevicePlatform>("ios");
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [pendingRequestAuth, setPendingRequestAuth] = useState<{
    requestId: string;
    deviceName: string;
    decision: "approved" | "denied";
  } | null>(null);
  const [requestPin, setRequestPin] = useState("");
  const [requestPinError, setRequestPinError] = useState<string | null>(null);
  const [resolvingRequest, setResolvingRequest] = useState(false);
  const [switchingAccountType, setSwitchingAccountType] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => setNowMs(Date.now()));
    const intervalId = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const enrollToken = new URLSearchParams(window.location.search).get("enroll")?.trim();
    if (enrollToken) {
      fetch("/api/sync/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: enrollToken }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setBannerError(
              data.error ??
                (isHe
                  ? "קישור הצימוד פג תוקף או כבר נוצל."
                  : "Enrollment link expired or already used.")
            );
          }
          // Strip ?enroll= from URL after consuming
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("enroll");
          window.history.replaceState({}, "", cleanUrl.toString());
        })
        .catch(() => {
          setBannerError(
            isHe ? "שגיאת חיבור בהפעלת קישור הצימוד." : "Connection error completing enrollment."
          );
        });
    }

    fetch("/api/auth")
      .then((r) => r.json())
      .then((data) => {
        if (data.authenticated) {
          setFamily(data.family);
          setDevices(data.devices ?? []);
          setRequests(data.requests ?? []);
          setSelectedId(data.devices?.[0]?.id ?? null);
          try {
            if (!window.localStorage.getItem(DASHBOARD_TOUR_STORAGE_KEY)) {
              setTourOpen(true);
            }
          } catch {}
        }
      })
      .catch(() => {
        setBannerError("שגיאת חיבור בטעינת החשבון / Connection error loading account.");
      })
      .finally(() => setLoading(false));
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // Proceed with local sign-out
    }
    setFamily(null);
    setDevices([]);
    setRequests([]);
    setSelectedId(null);
    setBannerError(null);
  };

  const handleSwitchAccountType = async () => {
    if (!family || switchingAccountType) return;
    const nextType: AccountType =
      family.accountType === "personal" ? "family" : "personal";
    setSwitchingAccountType(true);
    setBannerError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_account_type",
          accountType: nextType,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBannerError(
          isHe
            ? "לא ניתן לעדכן את סוג החשבון כרגע. נסה שוב."
            : (data.error ?? "Failed to update account type.")
        );
        return;
      }
      if (data.family) {
        setFamily(data.family);
      } else {
        setFamily((prev) => (prev ? { ...prev, accountType: nextType } : prev));
      }
    } catch {
      setBannerError(
        isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again."
      );
    } finally {
      setSwitchingAccountType(false);
    }
  };

  const handleCreateDevice = async (pairImmediately: boolean) => {
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim() || `${newPlatform.toUpperCase()} Device`,
          platform: newPlatform,
          pairImmediately,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCreateError(
          isHe
            ? data.code === "RATE_LIMITED"
              ? "יותר מדי בקשות. נסה שוב בעוד דקה."
              : "לא ניתן ליצור את המכשיר כרגע. נסה שוב."
            : (data.error ?? "Failed to create device.")
        );
        return;
      }
      if (pairImmediately && data.device) {
        setDevices((prev) => [...prev, data.device]);
        setSelectedId(data.device.id);
        setAddModalOpen(false);
        setNewName("");
        setGeneratedCode(null);
      } else if (data.pairing?.code) {
        setGeneratedCode(data.pairing.code);
      }
    } catch {
      setCreateError(
        isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  const submitResolveRequest = async (
    requestId: string,
    decision: "approved" | "denied",
    guardianPin?: string
  ) => {
    setResolvingRequest(true);
    setRequestPinError(null);
    setBannerError(null);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          decision,
          guardianPin: guardianPin || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "TIME_DELAY_COOLDOWN" && data.unlockAvailableAt) {
          const untilFormatted = new Date(String(data.unlockAvailableAt)).toLocaleString(
            isHe ? "he-IL" : "en-US",
            { dateStyle: "short", timeStyle: "short" }
          );
          const msg = isHe
            ? `המכשיר במצב המתנת שיקול דעת — האישור יתאפשר לאחר ${untilFormatted}.`
            : `Time-delay cooldown active — approval available after ${untilFormatted}.`;
          const targetReq = requests.find((r) => r.id === requestId);
          if (targetReq) {
            setDevices((prev) =>
              prev.map((d) =>
                d.id === targetReq.deviceId
                  ? { ...d, policy: { ...d.policy, unlockAvailableAt: String(data.unlockAvailableAt) } }
                  : d
              )
            );
          }
          if (pendingRequestAuth) setRequestPinError(msg);
          else setBannerError(msg);
          return;
        }
        const msg =
          data.code === "GUARDIAN_PIN_REQUIRED"
            ? isHe
              ? "קוד שותף שגוי או חסר — נדרש קוד תקין לאישור הבקשה."
              : (data.error ?? "Valid Guardian PIN is required.")
            : data.code === "RATE_LIMITED"
              ? isHe
                ? "בוצעו יותר מדי ניסיונות. נסה שוב בעוד מספר דקות."
                : "Too many attempts. Please try again shortly."
              : isHe
                ? "לא ניתן לעדכן את סטטוס הבקשה. נסה שוב."
                : (data.error ?? "Failed to resolve request.");
        if (pendingRequestAuth) {
          setRequestPinError(msg);
        } else {
          setBannerError(msg);
        }
        return;
      }
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? data.request : r))
      );
      if (decision === "approved" && data.request?.deviceId) {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === data.request.deviceId
              ? {
                  ...d,
                  policy: {
                    ...d.policy,
                    allowRemoteUninstall: true,
                    unlockAvailableAt: null,
                  },
                }
              : d
          )
        );
      }
      setPendingRequestAuth(null);
      setRequestPin("");
      setRequestPinError(null);
    } catch {
      const msg = isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again.";
      if (pendingRequestAuth) {
        setRequestPinError(msg);
      } else {
        setBannerError(msg);
      }
    } finally {
      setResolvingRequest(false);
    }
  };

  const handleResolveRequestClick = (
    req: GuardianRequestDto,
    decision: "approved" | "denied"
  ) => {
    const dev = devices.find((d) => d.id === req.deviceId);
    if (dev?.policy.lockMode === "guardian_pin" && dev.policy.hasGuardianPin) {
      setRequestPin("");
      setRequestPinError(null);
      setPendingRequestAuth({
        requestId: req.id,
        deviceName: req.deviceName,
        decision,
      });
      return;
    }
    void submitResolveRequest(req.id, decision);
  };

  const copyPairingCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const platformOptions: SelectOption<DevicePlatform>[] = [
    { value: "ios", label: "iPhone / iPad (iOS)", icon: <PlatformBrandIcon platform="ios" /> },
    { value: "android", label: "Android", icon: <PlatformBrandIcon platform="android" /> },
    { value: "windows", label: "Windows", icon: <PlatformBrandIcon platform="windows" /> },
    { value: "macos", label: "macOS", icon: <PlatformBrandIcon platform="macos" /> },
    { value: "linux", label: "Linux", icon: <PlatformBrandIcon platform="linux" /> },
  ];

  if (loading) {
    return (
      <div
        style={{ color: "var(--fg-muted)" }}
        className="mx-auto max-w-[1240px] px-5 py-28 text-center text-sm"
      >
        {isHe ? "טוען את החשבון..." : "Loading your account..."}
      </div>
    );
  }

  if (!family) {
    return (
      <AuthGate
        onAuthenticated={(data) => {
          setFamily(data.family);
          setDevices(data.devices);
          setRequests(data.requests);
          setSelectedId(data.devices[0]?.id ?? null);
          setBannerError(null);
          try {
            if (!window.localStorage.getItem(DASHBOARD_TOUR_STORAGE_KEY)) {
              setTourOpen(true);
            }
          } catch {}
        }}
      />
    );
  }

  const isDemo = family.email === "demo@shomer.app";
  const isPersonal = family.accountType === "personal";
  const selectedDevice = devices.find((d) => d.id === selectedId) ?? devices[0] ?? null;
  const pendingRequests = requests.filter((r) => r.status === "pending");

  return (
    <div dir={dir} className="mx-auto max-w-[1240px] overflow-x-clip px-4 py-6 sm:px-8 sm:py-10">
      {bannerError && (
        <div
          role="alert"
          style={{ borderRadius: "var(--radius-control)" }}
          className="mb-6 flex items-center justify-between gap-3 border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13.5px] text-red-400"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label={isHe ? "סגור הודעה" : "Dismiss"}
            className="rounded-full p-1 hover:bg-red-500/20 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[270px_1fr] lg:gap-10">
        {/* Calm Sidebar */}
        <aside className="min-w-0 space-y-4 lg:space-y-8">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div style={{ color: "var(--fg)" }} className="truncate text-[17px] font-semibold">
                  {family.name}
                </div>
                <div style={{ color: "var(--fg-dim)" }} className="truncate text-[12.5px]">
                  {family.email}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                style={{ color: "var(--fg-dim)" }}
                className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-full border border-transparent transition-colors hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                title={isHe ? "התנתק" : "Sign out"}
                aria-label={isHe ? "התנתק" : "Sign out"}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>

            <div data-tour="account-switcher" className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand)",
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold"
              >
                {isPersonal ? (
                  <User className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Users className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {isPersonal
                    ? isHe
                      ? "חשבון אישי"
                      : "Personal"
                    : isHe
                      ? "חשבון משפחתי"
                      : "Family"}
                </span>
              </span>

              <button
                type="button"
                disabled={switchingAccountType}
                onClick={() => void handleSwitchAccountType()}
                style={{
                  color: "var(--fg-muted)",
                  borderColor: "var(--border)",
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer disabled:opacity-50"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {switchingAccountType
                    ? isHe
                      ? "מעדכן..."
                      : "Switching..."
                    : isPersonal
                      ? isHe
                        ? "עבור למשפחתי"
                        : "Switch to Family"
                      : isHe
                        ? "עבור לאישי"
                        : "Switch to Personal"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTourOpen(true)}
                style={{
                  color: "var(--brand)",
                  borderColor: "var(--border)",
                  backgroundColor: "var(--brand-soft)",
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-opacity hover:opacity-85 cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span>{isHe ? "סיור מודרך" : "Interactive Tour"}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span style={{ color: "var(--fg-dim)" }} className="text-[12px] font-semibold">
                {isPersonal
                  ? isHe
                    ? "המכשירים שלי"
                    : "My Devices"
                  : isHe
                    ? "מכשירי המשפחה"
                    : "Family Devices"}
              </span>
              <button
                data-tour="add-device"
                type="button"
                onClick={() => {
                  setAddModalOpen(true);
                  setGeneratedCode(null);
                  setCreateError(null);
                }}
                style={{ color: "var(--brand)" }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors hover:bg-[var(--brand-soft)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>{isHe ? "הוסף מכשיר" : "Add device"}</span>
              </button>
            </div>

            {/* Mobile: sleek 1-tap horizontal scrollable device pill strip */}
            {devices.length > 0 && (
              <div
                role="tablist"
                aria-label={isHe ? "בחירת מכשיר" : "Select device"}
                className="flex overflow-x-auto gap-2 pb-1 lg:hidden"
              >
                {devices.map((d) => {
                  const active = selectedDevice?.id === d.id;
                  const synced = isRecentlySynced(d.lastSyncedAt, nowMs);
                  const statusTitle = synced
                    ? isHe
                      ? "מסונכרן"
                      : "Synced"
                    : d.lastSyncedAt
                      ? isHe
                        ? "לא מקוון"
                        : "Offline"
                      : isHe
                        ? "ממתין לסנכרון"
                        : "Waiting for sync";
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedId(d.id)}
                      style={{
                        backgroundColor: active ? "var(--brand-soft)" : "var(--bg-card)",
                        borderColor: active ? "var(--brand)" : "var(--border)",
                        color: active ? "var(--fg)" : "var(--fg-muted)",
                      }}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      <PlatformBrandIcon
                        platform={d.platform}
                        className="h-4 w-4 shrink-0"
                        style={{ color: active ? "var(--brand)" : "var(--fg-dim)" }}
                      />
                      <span className="max-w-[160px] truncate">{d.name}</span>
                      <span
                        title={statusTitle}
                        aria-label={statusTitle}
                        style={{ backgroundColor: synced ? "var(--ok)" : "var(--warn)" }}
                        className="h-2 w-2 shrink-0 rounded-full"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Desktop: full vertical device list */}
            <div className="hidden space-y-1.5 lg:block">
              {devices.map((d) => {
                const active = selectedDevice?.id === d.id;
                const synced = isRecentlySynced(d.lastSyncedAt, nowMs);
                const statusTitle = synced
                  ? isHe
                    ? "מסונכרן"
                    : "Synced"
                  : d.lastSyncedAt
                    ? isHe
                      ? "לא מקוון"
                      : "Offline"
                    : isHe
                      ? "ממתין לסנכרון"
                      : "Waiting for sync";
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    style={{
                      backgroundColor: active ? "var(--brand-soft)" : "transparent",
                      color: active ? "var(--fg)" : "var(--fg-muted)",
                      borderRadius: "var(--radius-control)",
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-3 text-start transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformBrandIcon
                        platform={d.platform}
                        className="h-4 w-4 shrink-0"
                        style={{ color: active ? "var(--brand)" : "var(--fg-dim)" }}
                      />
                      <span className="truncate text-[14px] font-medium">{d.name}</span>
                    </div>
                    <span
                      title={statusTitle}
                      aria-label={statusTitle}
                      style={{ backgroundColor: synced ? "var(--ok)" : "var(--warn)" }}
                      className="h-2 w-2 shrink-0 rounded-full"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {requests.length > 0 && (
            <div style={{ borderTop: "1px solid var(--border)" }} className="pt-6">
              <div className="mb-3 flex items-center justify-between">
                <span
                  style={{ color: "var(--fg-dim)" }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{isHe ? "בקשות אישור" : "Requests"}</span>
                </span>
                {pendingRequests.length > 0 && (
                  <span
                    style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  >
                    {pendingRequests.length}
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {requests.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border)",
                      borderRadius: "var(--radius-control)",
                    }}
                    className="border p-3.5 text-[12.5px]"
                  >
                    <div style={{ color: "var(--fg)" }} className="font-semibold">
                      {r.deviceName}
                    </div>
                    <p style={{ color: "var(--fg-muted)" }} className="mt-1 break-words">
                      {r.reason}
                    </p>
                    {r.status === "pending" ? (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={resolvingRequest}
                          onClick={() => handleResolveRequestClick(r, "approved")}
                          className="t3-btn-primary inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 py-1.5 text-[12px] cursor-pointer disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isHe ? "אשר" : "Approve"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={resolvingRequest}
                          onClick={() => handleResolveRequestClick(r, "denied")}
                          className="t3-btn-ghost inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 py-1.5 text-[12px] cursor-pointer disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{isHe ? "דחה" : "Deny"}</span>
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{ color: r.status === "approved" ? "var(--ok)" : "var(--fg-dim)" }}
                        className="mt-2 text-[11.5px] font-semibold"
                      >
                        {r.status === "approved"
                          ? isHe
                            ? "אושר ✓"
                            : "Approved ✓"
                          : isHe
                            ? "נדחה"
                            : "Denied"}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <section className="min-w-0">
          {selectedDevice ? (
            <DeviceEditor
              key={selectedDevice.id}
              device={selectedDevice}
              activeSection={activeSection}
              isDemo={isDemo}
              onUpdated={(updated) =>
                setDevices((prev) =>
                  prev.map((d) => (d.id === updated.id ? updated : d))
                )
              }
              onDeleted={(id) => {
                const rest = devices.filter((d) => d.id !== id);
                setDevices(rest);
                setRequests((prev) => prev.filter((r) => r.deviceId !== id));
                setSelectedId((cur) => (cur === id ? (rest[0]?.id ?? null) : cur));
              }}
            />
          ) : (
            <div className="t3-tile p-12 text-center">
              <p style={{ color: "var(--fg-muted)" }} className="text-[15px]">
                {isHe
                  ? "לחץ על 'הוסף מכשיר' כדי לחבר את הטלפון או המחשב הראשון שלך."
                  : "Click 'Add device' to connect your first phone or computer."}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Add Device Modal with Custom Accessible Select */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        dir={dir}
        title={isHe ? "חיבור מכשיר חדש לחשבון" : "Connect a new device"}
        subtitle={
          isHe
            ? "בחר את סוג המכשיר, צור קוד חיבור או חבר אותו ישירות ללוח הבקרה."
            : "Pick the device type, generate a pairing code, or connect it directly."
        }
      >
        <div className="space-y-4">
          <div>
            <label style={{ color: "var(--fg-muted)" }} className="mb-1.5 block text-[13px] font-medium">
              {isHe ? "שם המכשיר" : "Device name"}
            </label>
            <input
              type="text"
              dir={dir}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={
                isPersonal
                  ? isHe
                    ? "למשל: המחשב שלי"
                    : "e.g. My Laptop"
                  : isHe
                    ? "למשל: אייפון של אבא"
                    : "e.g. Dad's iPhone"
              }
              className="shomer-input w-full px-4 py-2.5 text-[14px]"
            />
          </div>

          <div>
            <label style={{ color: "var(--fg-muted)" }} className="mb-1.5 block text-[13px] font-medium">
              {isHe ? "מערכת הפעלה" : "Platform"}
            </label>
            <CustomSelect
              value={newPlatform}
              options={platformOptions}
              onChange={setNewPlatform}
              dir={dir}
              ariaLabel={isHe ? "מערכת הפעלה" : "Platform"}
            />
          </div>

          {createError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-400"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          {generatedCode && (
            <div
              style={{
                backgroundColor: "var(--brand-soft)",
                borderRadius: "var(--radius-control)",
              }}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <div style={{ color: "var(--fg-muted)" }} className="text-[11.5px]">
                  {isHe ? "קוד חיבור (תקף ל-15 דקות):" : "Pairing code (valid 15 min):"}
                </div>
                <div
                  dir="ltr"
                  style={{ color: "var(--brand)" }}
                  className="font-mono text-xl font-bold tracking-wider"
                >
                  {generatedCode}
                </div>
              </div>
              <button
                type="button"
                onClick={copyPairingCode}
                className="t3-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] cursor-pointer"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" style={{ color: "var(--ok)" }} /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? (isHe ? "הועתק" : "Copied") : isHe ? "העתק" : "Copy"}</span>
              </button>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreateDevice(false)}
              className="t3-btn-ghost px-4 py-2.5 text-[13px] cursor-pointer disabled:opacity-60"
            >
              {isHe ? "צור קוד חיבור" : "Generate code"}
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreateDevice(true)}
              className="t3-btn-primary px-5 py-2.5 text-[13px] cursor-pointer disabled:opacity-60"
            >
              {isHe ? "חבר מכשיר מיד" : "Connect now"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Guardian PIN Modal for Resolving Unlock Requests */}
      <Modal
        open={Boolean(pendingRequestAuth)}
        onClose={() => {
          if (!resolvingRequest) {
            setPendingRequestAuth(null);
            setRequestPinError(null);
          }
        }}
        dir={dir}
        title={
          pendingRequestAuth?.decision === "approved"
            ? isHe
              ? `אישור בקשה עבור ${pendingRequestAuth.deviceName}`
              : `Approve request for ${pendingRequestAuth?.deviceName ?? ""}`
            : isHe
              ? `דחיית בקשה עבור ${pendingRequestAuth?.deviceName ?? ""}`
              : `Deny request for ${pendingRequestAuth?.deviceName ?? ""}`
        }
        subtitle={
          isHe
            ? `המכשיר נעול באמצעות קוד שותף. הזן את קוד השותף כדי להשלים את הפעולה${isDemo ? " (קוד הדמו: 482910)" : ""}.`
            : `This device is protected by Guardian PIN. Enter the PIN to confirm${isDemo ? " (Demo PIN: 482910)" : ""}.`
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pendingRequestAuth) return;
            void submitResolveRequest(
              pendingRequestAuth.requestId,
              pendingRequestAuth.decision,
              requestPin
            );
          }}
          className="space-y-4"
        >
          <input
            type="password"
            dir="ltr"
            autoFocus
            required
            value={requestPin}
            onChange={(e) => setRequestPin(e.target.value)}
            placeholder={isHe ? "הזן קוד שותף..." : "Enter Guardian PIN..."}
            className="shomer-input w-full px-4 py-3 text-[15px]"
          />
          {requestPinError && (
            <p role="alert" className="text-[13px] text-red-400">
              {requestPinError}
            </p>
          )}
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={resolvingRequest}
              onClick={() => setPendingRequestAuth(null)}
              className="t3-btn-ghost px-4 py-2 text-[13px] cursor-pointer disabled:opacity-50"
            >
              {isHe ? "ביטול" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={resolvingRequest}
              className="t3-btn-primary px-5 py-2 text-[13px] cursor-pointer disabled:opacity-60"
            >
              {resolvingRequest
                ? isHe
                  ? "מאמת..."
                  : "Verifying..."
                : isHe
                  ? "אשר"
                  : "Confirm"}
            </button>
          </div>
        </form>
      </Modal>

      <SpotlightTour
        open={tourOpen}
        isHe={isHe}
        steps={DASHBOARD_TOUR_STEPS}
        onClose={() => {
          setTourOpen(false);
          try {
            window.localStorage.setItem(DASHBOARD_TOUR_STORAGE_KEY, "1");
          } catch {}
        }}
      />
    </div>
  );
}
