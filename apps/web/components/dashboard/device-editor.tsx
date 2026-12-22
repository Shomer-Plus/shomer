"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Lock,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { ANDROID_APK_URL, WINDOWS_INSTALLER_URL } from "@/lib/downloads";
import { ESSENTIAL_APPS } from "@/lib/app-catalog";
import { PlatformBrandIcon } from "@/components/brand-icons";
import { Modal } from "@/components/ui/modal";
import {
  applyProtectionProfileToPatch,
  type ProtectionProfileId,
} from "@/lib/domain/protection-profiles";
import { AnalyticsView } from "./analytics-view";
import { AndroidSetupBanner } from "./android-setup-banner";
import { AppsSelector } from "./apps-selector";
import { FilteringModeSelector } from "./filtering-mode-selector";
import { PolicyDomainSearch } from "./policy-domain-search";
import { ProtectionProfileBar } from "./protection-profile-bar";
import { SchedulesPanel } from "./schedules-panel";
import { ServicesToggleGrid } from "./services-toggle-grid";
import type { FilteringMode } from "@/lib/domain/filtering-mode";
import type { ScheduleRule } from "@/lib/domain/schedules";
import {
  levelBaselineCategories,
  toggleServiceAccess,
  type CategoryId,
  type ServiceId,
} from "@/lib/domain/services-catalog";
import type { LockMode, PolicyLevel, PublicDevice } from "./types";

export type EditorSection = "protection" | "apps" | "schedules" | "analytics" | "lock";

interface DeviceEditorProps {
  device: PublicDevice;
  activeSection?: EditorSection;
  isDemo?: boolean;
  onUpdated: (device: PublicDevice) => void;
  onDeleted: (deviceId: string) => void;
}

const SYNC_FRESH_MS = 10 * 60 * 1000;

const CATEGORY_LABELS: ReadonlyArray<{ id: CategoryId; he: string; en: string }> = [
  { id: "adult", he: "תוכן למבוגרים", en: "Adult content" },
  { id: "gambling", he: "הימורים", en: "Gambling" },
  { id: "social", he: "רשתות חברתיות", en: "Social networks" },
  { id: "video", he: "וידאו וסטרימינג", en: "Video & streaming" },
  { id: "gaming", he: "משחקים", en: "Gaming" },
  { id: "dating", he: "היכרויות", en: "Dating" },
  { id: "bypass", he: "עקיפת סינון (VPN / Proxy)", en: "Filter bypass (VPN / Proxy)" },
  { id: "ai_chat", he: "צ'אטבוטים ו-AI", en: "AI chatbots" },
  { id: "news_gossip", he: "חדשות ורכילות", en: "News & gossip" },
  { id: "ads_trackers", he: "פרסומות ומעקב", en: "Ads & trackers" },
  { id: "app_stores", he: "חנויות אפליקציות", en: "App stores" },
];

function StepHeader({
  step,
  title,
  subtitle,
}: {
  step: number;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
        >
          {step}
        </span>
        <h2 style={{ color: "var(--fg)" }} className="text-[16px] font-semibold tracking-tight">
          {title}
        </h2>
      </div>
      <p style={{ color: "var(--fg-muted)" }} className="text-[13px] leading-relaxed">
        {subtitle}
      </p>
    </div>
  );
}

function normalizeDomainInput(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0]
    .trim();
  if (!cleaned || cleaned.length > 253 || !cleaned.includes(".")) return null;
  if (!/^[a-z0-9.-]+$/.test(cleaned)) return null;
  return cleaned;
}

function formatUnlockTime(iso: string, isHe: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(isHe ? "he-IL" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function isFutureIso(iso: string | null | undefined, nowMs: number): boolean {
  if (!iso || nowMs === 0) return false;
  const ts = Date.parse(iso);
  return !Number.isNaN(ts) && ts > nowMs;
}

export function DeviceEditor({
  device,
  activeSection = "protection",
  isDemo = false,
  onUpdated,
  onDeleted,
}: DeviceEditorProps) {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";

  const tab = activeSection;
  const [profilePreset, setProfilePreset] = useState<ProtectionProfileId>(
    device.policy.profilePreset ?? (device.policy.level === "kosher" ? "kosher_business" : "custom")
  );
  const [allowKosherTube, setAllowKosherTube] = useState<boolean>(
    device.policy.allowKosherTube ?? false
  );
  const [level, setLevel] = useState<PolicyLevel>(device.policy.level);
  const [allowedAppIds, setAllowedAppIds] = useState<string[]>(
    device.policy.allowedAppIds
  );
  const [hideAppStore, setHideAppStore] = useState(device.policy.hideAppStore);
  const [blockGoogleImages, setBlockGoogleImages] = useState(
    device.policy.blockGoogleImages
  );
  const [blockWhatsAppChannels, setBlockWhatsAppChannels] = useState(
    device.policy.blockWhatsAppChannels
  );
  const [enforceSafeSearch, setEnforceSafeSearch] = useState(
    device.policy.enforceSafeSearch ?? true
  );
  const [allowRemoteUninstall, setAllowRemoteUninstall] = useState(
    device.policy.allowRemoteUninstall ?? false
  );
  const [customBlocklist, setCustomBlocklist] = useState<string[]>(
    device.policy.customBlocklist ?? []
  );
  const [customAllowlist, setCustomAllowlist] = useState<string[]>(
    device.policy.customAllowlist ?? []
  );
  const [enabledCategories, setEnabledCategories] = useState<string[]>(
    device.policy.enabledCategories ?? []
  );
  const [blockedServices, setBlockedServices] = useState<string[]>(
    device.policy.blockedServices ?? []
  );
  const [allowedServices, setAllowedServices] = useState<string[]>(
    device.policy.allowedServices ?? []
  );
  const [filteringMode, setFilteringMode] = useState<FilteringMode>(
    device.policy.filteringMode ?? "local_on_device"
  );
  const [customProxyUrl, setCustomProxyUrl] = useState<string>(
    device.policy.customProxyUrl ?? ""
  );
  const [schedules, setSchedules] = useState<ScheduleRule[]>(
    device.policy.schedules ?? []
  );
  const [blockInput, setBlockInput] = useState("");
  const [allowInput, setAllowInput] = useState("");
  const [domainError, setDomainError] = useState<string | null>(null);
  const [levelDetailsOpen, setLevelDetailsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [lockMode, setLockMode] = useState<LockMode>(device.policy.lockMode);
  const [newGuardianPin, setNewGuardianPin] = useState("");
  const [cooldownUntil, setCooldownUntil] = useState<string | null>(
    device.policy.unlockAvailableAt ?? null
  );

  const [pinModalAction, setPinModalAction] = useState<"save" | "pair" | null>(
    null
  );
  const [verifyPin, setVerifyPin] = useState("");
  const [pinModalError, setPinModalError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [pairCodeModal, setPairCodeModal] = useState<string | null>(null);
  const [pairLoading, setPairLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePin, setDeletePin] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [windowsRelease, setWindowsRelease] = useState<{
    version?: string;
    sha256?: string;
  } | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);
  const [copiedLinuxCmd, setCopiedLinuxCmd] = useState<"install" | "reset" | null>(
    null
  );

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => setNowMs(Date.now()));
    const intervalId = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (device.platform !== "windows") return;
    let cancelled = false;
    fetch("/api/version")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || typeof data !== "object") return;
        const sha256 =
          typeof data.sha256 === "string"
            ? data.sha256
            : typeof data.windows?.sha256 === "string"
              ? data.windows.sha256
              : typeof data.installerSha256 === "string"
                ? data.installerSha256
                : undefined;
        const version =
          typeof data.version === "string"
            ? data.version
            : typeof data.windows?.version === "string"
              ? data.windows.version
              : undefined;
        if (sha256 || version) {
          setWindowsRelease({ version, sha256 });
        }
      })
      .catch(() => {
        // Gracefully ignore when /api/version is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [device.platform]);

  const isGuardianLocked =
    device.policy.lockMode === "guardian_pin" && device.policy.hasGuardianPin;

  const isSyncedRecently = (() => {
    if (!device.lastSyncedAt || nowMs === 0) return false;
    const ts = Date.parse(device.lastSyncedAt);
    if (Number.isNaN(ts)) return false;
    return nowMs - ts <= SYNC_FRESH_MS;
  })();

  const activeCooldown = isFutureIso(cooldownUntil, nowMs) ? cooldownUntil : null;

  const executeGeneratePairCode = async (pin?: string) => {
    setPairLoading(true);
    setPinModalError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/devices/${device.id}/pair-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pin ? { guardianPin: pin } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "TIME_DELAY_COOLDOWN" && data.unlockAvailableAt) {
          setCooldownUntil(String(data.unlockAvailableAt));
          const formatted = formatUnlockTime(String(data.unlockAvailableAt), isHe);
          const msg = isHe
            ? `השהיית זמן פעילה — ניתן יהיה לבצע שינויים החל מ-${formatted}.`
            : `Time-delay cooldown active — changes unlock at ${formatted}.`;
          setStatusMsg({ type: "err", text: msg });
          setPinModalAction(null);
          return;
        }
        const msg =
          data.code === "GUARDIAN_PIN_REQUIRED"
            ? isHe
              ? "קוד שותף שגוי או חסר — נדרש קוד תקין ליצירת קוד חיבור."
              : (data.error ?? "Valid Guardian PIN is required to generate a pairing code.")
            : isHe
              ? "לא ניתן ליצור קוד חיבור כרגע. נסה שוב."
              : (data.error ?? "Failed to generate pairing code.");
        if (pinModalAction === "pair") {
          setPinModalError(msg);
        } else {
          setStatusMsg({ type: "err", text: msg });
        }
        return;
      }
      if (data.pairing?.code) {
        setPinModalAction(null);
        setVerifyPin("");
        setPairCodeModal(data.pairing.code);
        setCopiedCode(false);
      }
    } catch {
      const msg = isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again.";
      if (pinModalAction === "pair") {
        setPinModalError(msg);
      } else {
        setStatusMsg({ type: "err", text: msg });
      }
    } finally {
      setPairLoading(false);
    }
  };

  const handlePairCodeClick = () => {
    if (isGuardianLocked) {
      setVerifyPin("");
      setPinModalError(null);
      setPinModalAction("pair");
      return;
    }
    void executeGeneratePairCode();
  };

  const handleCopyCode = async () => {
    if (!pairCodeModal) return;
    try {
      await navigator.clipboard.writeText(pairCodeModal);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const toggleApp = (id: string) => {
    setAllowedAppIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const addDomain = (target: "block" | "allow") => {
    setDomainError(null);
    const raw = target === "block" ? blockInput : allowInput;
    const domain = normalizeDomainInput(raw);
    if (!domain) {
      setDomainError(
        isHe
          ? "הזן שם דומיין תקין (למשל: example.com)"
          : "Enter a valid domain name (e.g. example.com)"
      );
      return;
    }
    if (target === "block") {
      if (!customBlocklist.includes(domain)) {
        setCustomBlocklist((prev) => [...prev, domain]);
      }
      setCustomAllowlist((prev) => prev.filter((d) => d !== domain));
      setBlockInput("");
    } else {
      if (!customAllowlist.includes(domain)) {
        setCustomAllowlist((prev) => [...prev, domain]);
      }
      setCustomBlocklist((prev) => prev.filter((d) => d !== domain));
      setAllowInput("");
    }
  };

  const handleSelectProfilePreset = (nextPreset: ProtectionProfileId) => {
    setProfilePreset(nextPreset);
    if (nextPreset === "custom") return;
    const resolved = applyProtectionProfileToPatch(nextPreset, { allowKosherTube });
    setLevel(resolved.level);
    setEnabledCategories(resolved.enabledCategories);
    setAllowedAppIds(resolved.allowedAppIds);
    setHideAppStore(resolved.hideAppStore);
    setBlockGoogleImages(resolved.blockGoogleImages);
    setBlockWhatsAppChannels(resolved.blockWhatsAppChannels);
    setEnforceSafeSearch(resolved.enforceSafeSearch);
    setCustomBlocklist(resolved.customBlocklist);
    setCustomAllowlist(resolved.customAllowlist);
    // Clear stale per-service overrides when switching presets so old allowedServices
    // (e.g. tiktok/instagram) never silently punch holes in the new protection preset.
    setBlockedServices([]);
    setAllowedServices([]);
  };

  const handleSelectLevel = (nextLevel: PolicyLevel) => {
    setLevel(nextLevel);
    if (nextLevel === "kosher") {
      handleSelectProfilePreset("kosher_business");
      return;
    }
    if (nextLevel === "strict") {
      handleSelectProfilePreset("strict_kids");
      return;
    }
    if (nextLevel === "family") {
      handleSelectProfilePreset("family_safe");
      return;
    }
    // basic or custom: clear stale preset so server does not override chosen level
    setProfilePreset("custom");
    if (nextLevel === "basic") {
      setEnabledCategories(["adult", "malware", "phishing"]);
      setHideAppStore(false);
      setBlockGoogleImages(false);
      setBlockWhatsAppChannels(false);
      setCustomBlocklist([]);
    }
  };

  const handleToggleKosherTube = (next: boolean) => {
    setAllowKosherTube(next);
    setAllowedAppIds((prev) =>
      next
        ? prev.includes("koshertube")
          ? prev
          : [...prev, "koshertube"]
        : prev.filter((id) => id !== "koshertube")
    );
  };

  const handleSetServiceBlocked = (serviceId: ServiceId, nextBlocked: boolean) => {
    const next = toggleServiceAccess(
      { level, enabledCategories, blockedServices, allowedServices, hideAppStore, allowKosherTube },
      serviceId,
      nextBlocked
    );
    setBlockedServices(next.blockedServices);
    setAllowedServices(next.allowedServices);
  };

  const baselineCategorySet = new Set<string>(levelBaselineCategories(level));

  const handleToggleCategory = (categoryId: CategoryId) => {
    if (baselineCategorySet.has(categoryId)) return;
    setEnabledCategories((prev) =>
      prev.includes(categoryId)
        ? prev.filter((c) => c !== categoryId)
        : [...prev, categoryId]
    );
  };

  const executeSave = async (pin?: string) => {
    setSaving(true);
    setStatusMsg(null);
    setPinModalError(null);
    try {
      const res = await fetch(`/api/devices/${device.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guardianPin: pin || undefined,
          patch: {
            profilePreset:
              (profilePreset === "kosher_business" && level === "kosher") ||
              (profilePreset === "strict_kids" && level === "strict") ||
              (profilePreset === "family_safe" && level === "family")
                ? profilePreset
                : "custom",
            allowKosherTube,
            level,
            enabledCategories,
            blockedServices,
            allowedServices,
            filteringMode,
            customProxyUrl: filteringMode === "cloud_deep_proxy" ? (customProxyUrl.trim() || null) : null,
            allowedAppIds,
            hideAppStore,
            blockGoogleImages,
            blockWhatsAppChannels,
            enforceSafeSearch,
            allowRemoteUninstall,
            customBlocklist,
            customAllowlist,
            schedules,
            lockMode,
            newGuardianPin: newGuardianPin.trim() || undefined,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "TIME_DELAY_COOLDOWN" && data.unlockAvailableAt) {
          setCooldownUntil(String(data.unlockAvailableAt));
          const formatted = formatUnlockTime(String(data.unlockAvailableAt), isHe);
          setStatusMsg({
            type: "err",
            text: isHe
              ? `הופעלה השהיית זמן (Time Delay). השינויים ייפתחו לשמירה ב-${formatted}.`
              : `Time-delay cooldown active. Policy changes unlock at ${formatted}.`,
          });
          setPinModalAction(null);
          return;
        }
        const msg =
          data.code === "GUARDIAN_PIN_REQUIRED"
            ? isHe
              ? "קוד שותף שגוי או חסר — לא ניתן לשמור שינויים במכשיר נעול."
              : (data.error ?? "Valid Guardian PIN is required.")
            : isHe
              ? "לא ניתן לשמור את ההגדרות כרגע. בדוק את הנתונים ונסה שוב."
              : (data.error ?? "Failed to update policy.");
        if (pinModalAction === "save") {
          setPinModalError(msg);
        } else {
          setStatusMsg({ type: "err", text: msg });
        }
        return;
      }
      onUpdated(data.device);
      setCooldownUntil(data.device?.policy?.unlockAvailableAt ?? null);
      setVerifyPin("");
      setNewGuardianPin("");
      setPinModalAction(null);
      setStatusMsg({
        type: "ok",
        text: isHe
          ? "ההגדרות נשמרו וסונכרנו למכשיר"
          : "Settings saved & synced",
      });
    } catch {
      const msg = isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again.";
      if (pinModalAction === "save") {
        setPinModalError(msg);
      } else {
        setStatusMsg({ type: "err", text: msg });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = () => {
    if (isGuardianLocked) {
      setVerifyPin("");
      setPinModalError(null);
      setPinModalAction("save");
      return;
    }
    void executeSave();
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/devices/${device.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isGuardianLocked && deletePin.trim()
            ? { guardianPin: deletePin.trim() }
            : {}
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "TIME_DELAY_COOLDOWN" && data.unlockAvailableAt) {
          setCooldownUntil(String(data.unlockAvailableAt));
          const formatted = formatUnlockTime(String(data.unlockAvailableAt), isHe);
          setDeleteError(
            isHe
              ? `לא ניתן להסיר בזמן השהיית זמן — ייפתח ב-${formatted}.`
              : `Cannot remove during time-delay cooldown — unlocks at ${formatted}.`
          );
          return;
        }
        setDeleteError(
          data.code === "GUARDIAN_PIN_REQUIRED"
            ? isHe
              ? "קוד שותף שגוי או חסר — נדרש קוד תקין להסרת המכשיר."
              : (data.error ?? "Valid Guardian PIN is required to remove this device.")
            : isHe
              ? "לא ניתן להסיר את המכשיר כרגע. נסה שוב."
              : (data.error ?? "Failed to remove device.")
        );
        return;
      }
      setDeleteModalOpen(false);
      setDeletePin("");
      onDeleted(device.id);
    } catch {
      setDeleteError(
        isHe ? "שגיאת חיבור. נסה שוב." : "Connection error. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyText = async (
    text: string,
    onDone: () => void
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {}
  };

  const levels: Array<{
    id: PolicyLevel;
    titleHe: string;
    titleEn: string;
    descHe: string;
    descEn: string;
    bulletsHe: string[];
    bulletsEn: string[];
  }> = [
    {
      id: "kosher",
      titleHe: "כשר ועסקי (הרמטי)",
      titleEn: "Kosher & Business",
      descHe:
        "מיועד לטלפון עבודה נקי — רק אפליקציות מאושרות, בלי רעש ובלי הסחות.",
      descEn:
        "Built for a clean work phone — only approved essentials, zero distractions.",
      bulletsHe: [
        "WhatsApp לשיחות וקבוצות (ללא ערוצים)",
        "Waze, בנקים, ביט וגוגל נקי ללא תמונות",
        "חוסם YouTube, TikTok, Instagram ו-App Store",
      ],
      bulletsEn: [
        "WhatsApp chats & groups (Channels blocked)",
        "Waze, banking & clean Google without image feeds",
        "Blocks YouTube, TikTok, Instagram & App Store",
      ],
    },
    {
      id: "family",
      titleHe: "משפחתי מאוזן",
      titleEn: "Balanced Family",
      descHe:
        "הגנה מלאה לבית ולילדים על כל האתרים והחיפושים, עם גלישה חופשית באתרים נקיים.",
      descEn:
        "Complete home & kids protection across all websites while keeping clean sites open.",
      bulletsHe: [
        "חסימה מוחלטת של תוכן למבוגרים והימורים",
        "כפיית SafeSearch ב-Google ו-YouTube",
        "חוסם שרתי עקיפה ו-VPN לא מאושרים",
      ],
      bulletsEn: [
        "Blocks adult content, gambling & phishing",
        "Enforces Google SafeSearch & YouTube Restricted",
        "Stops bypass proxies and external DoH",
      ],
    },
    {
      id: "strict",
      titleHe: "מיקוד ולמידה",
      titleEn: "Deep Focus",
      descHe:
        "לעבודה עמוקה, סטודנטים ולימודים — מעלים רשתות חברתיות וסטרימינג.",
      descEn:
        "Designed for deep work and study — removes social feeds and streaming.",
      bulletsHe: [
        "חוסם TikTok, Instagram, X, Reddit ו-Shorts",
        "חוסם אתרי משחקים ובידור בשעות מיקוד",
        "כולל את כל הגנות הבטיחות והחיפוש הנקי",
      ],
      bulletsEn: [
        "Blocks TikTok, Instagram, X, Reddit & Shorts",
        "Blocks gaming & streaming platforms",
        "Includes full adult & SafeSearch protection",
      ],
    },
    {
      id: "basic",
      titleHe: "הגנה בסיסית",
      titleEn: "Essential Safety",
      descHe:
        "שכבת הגנה קלילה ושקופה שמונעת חשיפה מקרית לתכנים מסוכנים.",
      descEn:
        "Lightweight safety layer preventing accidental exposure to unsafe sites.",
      bulletsHe: [
        "חסימת אתרי מבוגרים, נוזקות ופישינג",
        "אכיפת חיפוש בטוח (SafeSearch)",
        "משאיר אפליקציות ורשתות פתוחות כרגיל",
      ],
      bulletsEn: [
        "Blocks adult sites, malware & phishing",
        "Enforces SafeSearch automatically",
        "Keeps everyday apps and networks open",
      ],
    },
  ];

  const downloadHref =
    device.platform === "ios"
      ? `/api/ios/profile/${device.id}`
      : device.platform === "android"
        ? ANDROID_APK_URL
        : device.platform === "macos"
          ? `/api/macos/profile/${device.id}`
          : device.platform === "linux"
            ? `/api/linux/setup/${device.id}`
            : WINDOWS_INSTALLER_URL;

  const downloadLabel =
    device.platform === "ios"
      ? isHe
        ? "הורד פרופיל לאייפון"
        : "Download iOS Profile"
      : device.platform === "android"
        ? isHe
          ? "הורד אפליקציית Android (.apk)"
          : "Download Android App (.apk)"
        : device.platform === "macos"
          ? isHe
            ? "הורד פרופיל macOS (.mobileconfig)"
            : "Download macOS Profile (.mobileconfig)"
          : device.platform === "linux"
            ? isHe
              ? "הורד סקריפט Linux (.sh)"
              : "Download Linux Setup (.sh)"
            : isHe
              ? "הורד ל-Windows (.exe)"
              : "Download Windows (.exe)";

  const syncLabel = isSyncedRecently
    ? isHe
      ? "מסונכרן"
      : "Synced"
    : device.lastSyncedAt
      ? isHe
        ? "לא מקוון"
        : "Offline"
      : isHe
        ? "ממתין לסנכרון"
        : "Waiting for sync";

  return (
    <div dir={dir} className="space-y-8">
      {/* Open Device Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full border"
            >
              <PlatformBrandIcon
                platform={device.platform}
                className="h-5 w-5"
                style={{ color: "var(--fg)" }}
              />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  style={{ color: "var(--fg)" }}
                  className="text-2xl font-semibold tracking-tight"
                >
                  {device.name}
                </h2>
                <span
                  style={{
                    backgroundColor: isSyncedRecently
                      ? "var(--brand-soft)"
                      : "rgba(245, 158, 11, 0.14)",
                    color: isSyncedRecently ? "var(--ok)" : "#d97706",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium"
                  title={
                    device.lastSyncedAt
                      ? `${isHe ? "סנכרון אחרון" : "Last synced"}: ${formatUnlockTime(device.lastSyncedAt, isHe)}`
                      : isHe
                        ? "המכשיר טרם הסתנכרן"
                        : "Device has not synced yet"
                  }
                >
                  {isSyncedRecently ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  <span>{syncLabel}</span>
                </span>
              </div>
              <p
                style={{ color: "var(--fg-muted)" }}
                className="mt-0.5 text-[13.5px]"
              >
                {isHe
                  ? "שינויים שתשמור כאן מסתנכרנים אוטומטית למכשיר ונשמרים במטמון המקומי."
                  : "Changes saved here sync automatically and stay cached on-device even offline."}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePairCodeClick}
            disabled={pairLoading}
            className="t3-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[13px] cursor-pointer disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            <span>{isHe ? "קוד חיבור" : "Pairing Code"}</span>
          </button>

          {(device.platform === "ios" || device.platform === "macos") && isGuardianLocked ? (
            <button
              type="button"
              onClick={async () => {
                const pin = window.prompt(
                  isHe
                    ? "הזן קוד שותף (Guardian PIN) להורדת הפרופיל:"
                    : "Enter Guardian PIN to download profile:"
                );
                if (!pin || !pin.trim()) return;
                try {
                  const res = await fetch(downloadHref, {
                    headers: { "x-guardian-pin": pin.trim() },
                  });
                  if (!res.ok) {
                    setStatusMsg({
                      type: "err",
                      text: isHe
                        ? "קוד שותף שגוי — לא ניתן להוריד את הפרופיל."
                        : "Invalid Guardian PIN — cannot download profile.",
                    });
                    return;
                  }
                  const blob = await res.blob();
                  const blobUrl = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = blobUrl;
                  a.download = `shomer-${device.platform}-${device.id}.mobileconfig`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(blobUrl);
                } catch {
                  setStatusMsg({
                    type: "err",
                    text: isHe ? "שגיאה בהורדת הפרופיל." : "Failed to download profile.",
                  });
                }
              }}
              className="t3-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[13px] cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{downloadLabel}</span>
            </button>
          ) : (
            <a
              href={downloadHref}
              download
              className="t3-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[13px]"
            >
              <Download className="h-4 w-4" />
              <span>{downloadLabel}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              setDeletePin("");
              setDeleteError(null);
              setDeleteModalOpen(true);
            }}
            disabled={deleting}
            style={{ color: "var(--fg-dim)" }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)] hover:text-red-400 cursor-pointer"
            title={isHe ? "הסר מכשיר" : "Remove device"}
            aria-label={isHe ? "הסר מכשיר" : "Remove device"}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active Time-Delay Cooldown Banner */}
      {activeCooldown && (
        <div
          role="status"
          style={{
            borderRadius: "var(--radius-control)",
            borderColor: "rgba(245, 158, 11, 0.35)",
            backgroundColor: "rgba(245, 158, 11, 0.10)",
          }}
          className="flex items-start gap-3 border px-4 py-3.5 text-[13.5px]"
        >
          <Clock
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: "#d97706" }}
          />
          <div>
            <div style={{ color: "var(--fg)" }} className="font-semibold">
              {isHe ? "השהיית זמן פעילה (Time Delay)" : "Time-Delay Cooldown Active"}
            </div>
            <div style={{ color: "var(--fg-muted)" }} className="mt-0.5">
              {isHe
                ? `בקשת הקלה או הסרה ממתינה להשהיה. השינויים ייפתחו החל מ-${formatUnlockTime(activeCooldown, true)}.`
                : `Unlock cooldown is in effect. Policy relaxation unlocks at ${formatUnlockTime(activeCooldown, false)}.`}
            </div>
          </div>
        </div>
      )}

      {/* Android install guidance: shown up-front only until the phone first syncs (then lives in Advanced) */}
      {device.platform === "android" && !device.lastSyncedAt && <AndroidSetupBanner isHe={isHe} />}

      {/* macOS Configuration Profile Guidance Banner */}
      {device.platform === "macos" && (
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
            borderRadius: "var(--radius-control)",
          }}
          className="flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-[13px]"
        >
          <div style={{ color: "var(--fg-muted)" }}>
            <strong style={{ color: "var(--fg)" }}>
              {isHe ? "התקנת פרופיל macOS: " : "macOS Configuration Profile: "}
            </strong>
            {isHe
              ? "הורד את קובץ ה-.mobileconfig, לחץ עליו פעמיים ולאחר מכן אשר בהגדרות המערכת → פרטיות ואבטחה → פרופילים."
              : "Download the .mobileconfig profile, double-click it, then approve in System Settings → Privacy & Security → Profiles."}
          </div>
          <a
            href={`/api/macos/profile/${device.id}`}
            download
            className="t3-btn-ghost inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[12.5px]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.mobileconfig</span>
          </a>
        </div>
      )}

      {/* Linux systemd-resolved DoT Setup & Reset Banner */}
      {device.platform === "linux" && (
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
            borderRadius: "var(--radius-control)",
          }}
          className="space-y-3 border px-4 py-3.5 text-[13px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2" style={{ color: "var(--fg)" }}>
              <Terminal className="h-4 w-4" style={{ color: "var(--brand)" }} />
              <strong>
                {isHe
                  ? "התקנה ואיפוס חירום ל-Linux (systemd-resolved DoT)"
                  : "Linux Setup & Emergency Reset (systemd-resolved DoT)"}
              </strong>
            </div>
            <a
              href={`/api/linux/setup/${device.id}`}
              download="shomer-linux-setup.sh"
              className="t3-btn-ghost inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[12.5px]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>shomer-linux-setup.sh</span>
            </a>
          </div>
          <p style={{ color: "var(--fg-muted)" }} className="text-[12.5px]">
            {isHe
              ? "לאחר ההורדה, הפעל בטרמינל (כולל אימות DNS אוטומטי ושחזור במקרה תקלה):"
              : "After downloading, run in your terminal (includes live DNS verification with automatic rollback on failure):"}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border)",
              }}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
            >
              <div className="min-w-0">
                <div style={{ color: "var(--fg-dim)" }} className="text-[11px]">
                  {isHe ? "התקנה והפעלה" : "Install & verify"}
                </div>
                <code
                  dir="ltr"
                  style={{ color: "var(--fg)" }}
                  className="block truncate font-mono text-[12px]"
                >
                  sudo bash shomer-linux-setup.sh
                </code>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleCopyText("sudo bash shomer-linux-setup.sh", () => {
                    setCopiedLinuxCmd("install");
                    setTimeout(() => setCopiedLinuxCmd(null), 2000);
                  })
                }
                className="t3-btn-ghost inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
              >
                {copiedLinuxCmd === "install" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedLinuxCmd === "install"
                    ? isHe
                      ? "הועתק"
                      : "Copied"
                    : isHe
                      ? "העתק"
                      : "Copy"}
                </span>
              </button>
            </div>
            <div
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border)",
              }}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
            >
              <div className="min-w-0">
                <div style={{ color: "var(--fg-dim)" }} className="text-[11px]">
                  {isHe ? "איפוס רשת לחירום" : "Emergency reset"}
                </div>
                <code
                  dir="ltr"
                  style={{ color: "var(--fg)" }}
                  className="block truncate font-mono text-[12px]"
                >
                  sudo bash shomer-linux-setup.sh --reset
                </code>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    "sudo bash shomer-linux-setup.sh --reset",
                    () => {
                      setCopiedLinuxCmd("reset");
                      setTimeout(() => setCopiedLinuxCmd(null), 2000);
                    }
                  )
                }
                className="t3-btn-ghost inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
              >
                {copiedLinuxCmd === "reset" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedLinuxCmd === "reset"
                    ? isHe
                      ? "הועתק"
                      : "Copied"
                    : isHe
                      ? "העתק"
                      : "Copy"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Page Navigation Links (Vercel/Linear underlined link rail — ZERO pill tabs!) */}
      <nav
        data-tour="device-tabs"
        aria-label={isHe ? "ניווט אזור ניהול" : "Dashboard navigation"}
        style={{ borderBottom: "1px solid var(--border)" }}
        className="flex items-center gap-1 overflow-x-auto pb-0 sm:gap-2"
      >
        {(
          [
            {
              id: "protection",
              href: "/dashboard",
              he: "הגנה",
              en: "Protection",
              icon: ShieldCheck,
              badge: null,
            },
            {
              id: "apps",
              href: "/dashboard/apps",
              he: "אפליקציות",
              en: "Apps",
              icon: LayoutGrid,
              badge: allowedAppIds.length,
            },
            {
              id: "schedules",
              href: "/dashboard/schedules",
              he: "זמנים",
              en: "Schedules",
              icon: Clock,
              badge: schedules.filter((s) => s.enabled).length || null,
            },
            {
              id: "analytics",
              href: "/dashboard/analytics",
              he: "סטטיסטיקה",
              en: "Analytics",
              icon: BarChart3,
              badge: null,
            },
            {
              id: "lock",
              href: "/dashboard/lock",
              he: "נעילה",
              en: "Lock",
              icon: Lock,
              badge: null,
            },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              style={{
                color: active ? "var(--fg)" : "var(--fg-muted)",
                borderBottomColor: active ? "var(--brand)" : "transparent",
              }}
              className="inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors hover:text-[var(--fg)] sm:gap-2 sm:px-3.5 sm:text-[13.5px]"
            >
              <Icon
                className="h-4 w-4 shrink-0"
                style={{ color: active ? "var(--brand)" : "var(--fg-dim)" }}
              />
              <span className="whitespace-nowrap">{isHe ? item.he : item.en}</span>
              {item.badge !== null && (
                <span
                  style={{
                    backgroundColor: active ? "var(--brand-soft)" : "var(--bg-subtle)",
                    color: active ? "var(--brand)" : "var(--fg-dim)",
                  }}
                  className="rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold"
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Dedicated Analytics Page (/dashboard/analytics) */}
      {tab === "analytics" && (
        <AnalyticsView
          isHe={isHe}
          isDemo={isDemo}
          deviceName={device.name}
          policyLevel={level}
        />
      )}

      {/* Protection page: calm 3-step flow (Level → Apps & Services → Personal Sites) + tucked-away Advanced */}
      {tab === "protection" && (
        <div className="space-y-10">
          {/* Step 1 — Protection level (1-click presets) */}
          <section aria-labelledby="step-level" className="space-y-4">
            <ProtectionProfileBar
              isHe={isHe}
              stepNumber={1}
              activePreset={profilePreset}
              allowKosherTube={allowKosherTube}
              blockAllImages={blockGoogleImages}
              onSelectPreset={handleSelectProfilePreset}
              onToggleKosherTube={handleToggleKosherTube}
              onToggleBlockAllImages={setBlockGoogleImages}
              extraToggles={[
                {
                  id: "safesearch",
                  icon: Search,
                  title: isHe ? "חיפוש בטוח (SafeSearch)" : "SafeSearch",
                  sub: isHe
                    ? "מסנן תוצאות חיפוש בגוגל, בינג ויוטיוב"
                    : "Filters Google, Bing & YouTube search results",
                  checked: enforceSafeSearch,
                  onToggle: () => setEnforceSafeSearch((v) => !v),
                },
                {
                  id: "whatsapp-channels",
                  icon: ShieldBan,
                  title: isHe ? "חסימת ערוצים ב-WhatsApp" : "Block WhatsApp Channels",
                  sub: isHe
                    ? "הודעות, שיחות וקבוצות ממשיכים לעבוד כרגיל"
                    : "Chats, calls and groups keep working as usual",
                  checked: blockWhatsAppChannels,
                  onToggle: () => setBlockWhatsAppChannels((v) => !v),
                },
              ]}
            />
          </section>

          {/* Step 2 — Apps & services with crystal-clear Blocked / Allowed */}
          <section aria-label={isHe ? "אפליקציות ושירותים" : "Apps & services"} className="space-y-4">
            <StepHeader
              step={2}
              title={isHe ? "אפליקציות ושירותים" : "Apps & Services"}
              subtitle={
                isHe
                  ? "לכל שירות בחרו \"חסום\" או \"מותר\". אם תתירו שירות שרמת ההגנה חוסמת — ההיתר שלכם תמיד גובר."
                  : "Choose \"Blocked\" or \"Allowed\" for each service. If you allow something the level blocks, your choice always wins."
              }
            />
            <ServicesToggleGrid
              isHe={isHe}
              level={level}
              enabledCategories={enabledCategories}
              blockedServices={blockedServices}
              allowedServices={allowedServices}
              hideAppStore={hideAppStore}
              allowKosherTube={allowKosherTube}
              onSetServiceBlocked={handleSetServiceBlocked}
            />
          </section>

          {/* Step 3 — Personal sites (allowlist / blocklist) */}
          <section aria-label={isHe ? "אתרים אישיים" : "Personal sites"} className="space-y-4">
            <StepHeader
              step={3}
              title={isHe ? "אתרים אישיים (רשימה לבנה / שחורה)" : "Personal Sites (Allowlist / Blocklist)"}
              subtitle={
                isHe
                  ? "אתר ברשימה הלבנה תמיד ייפתח — גובר על כל קטגוריה."
                  : "A site on the allowlist always opens — it beats every category."
              }
            />

            {domainError && (
              <p role="alert" className="text-[13px] font-medium text-red-400">
                {domainError}
              </p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {/* Custom Allowlist (first: the most common parent request) */}
              <div
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-card)",
                }}
                className="border p-4 space-y-3"
              >
                <h3 className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
                  <ShieldCheck className="h-4 w-4" style={{ color: "var(--ok)" }} />
                  <span>{isHe ? "רשימה לבנה — תמיד פתוח" : "Allowlist — always open"}</span>
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={allowInput}
                    onChange={(e) => setAllowInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDomain("allow");
                      }
                    }}
                    aria-label={isHe ? "הוספת אתר לרשימה הלבנה" : "Add a site to the allowlist"}
                    placeholder="trusted-site.org"
                    className="shomer-input min-w-0 flex-1 px-3 py-2 text-[13.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => addDomain("allow")}
                    className="t3-btn-ghost inline-flex shrink-0 items-center gap-1 px-3 py-2 text-[13px] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isHe ? "התר" : "Allow"}</span>
                  </button>
                </div>
                {customAllowlist.length === 0 ? (
                  <p style={{ color: "var(--fg-dim)" }} className="text-[12.5px]">
                    {isHe ? "עדיין אין אתרים ברשימה הלבנה." : "No allowed sites yet."}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {customAllowlist.map((domain) => (
                      <span
                        key={domain}
                        dir="ltr"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--ok)",
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12px]"
                      >
                        <span>{domain}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomAllowlist((prev) =>
                              prev.filter((d) => d !== domain)
                            )
                          }
                          aria-label={`Remove ${domain}`}
                          className="rounded-full p-0.5 hover:opacity-70 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Blocklist */}
              <div
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-card)",
                }}
                className="border p-4 space-y-3"
              >
                <h3 className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
                  <ShieldAlert className="h-4 w-4 text-red-400" />
                  <span>{isHe ? "רשימה שחורה — תמיד חסום" : "Blocklist — always blocked"}</span>
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={blockInput}
                    onChange={(e) => setBlockInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDomain("block");
                      }
                    }}
                    aria-label={isHe ? "הוספת אתר לרשימה השחורה" : "Add a site to the blocklist"}
                    placeholder="example.com"
                    className="shomer-input min-w-0 flex-1 px-3 py-2 text-[13.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => addDomain("block")}
                    className="t3-btn-ghost inline-flex shrink-0 items-center gap-1 px-3 py-2 text-[13px] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isHe ? "חסום" : "Block"}</span>
                  </button>
                </div>
                {customBlocklist.length === 0 ? (
                  <p style={{ color: "var(--fg-dim)" }} className="text-[12.5px]">
                    {isHe ? "עדיין אין אתרים ברשימה השחורה." : "No blocked sites yet."}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {customBlocklist.map((domain) => (
                      <span
                        key={domain}
                        dir="ltr"
                        className="inline-flex items-center gap-1.5 rounded-full border border-red-500/25 bg-red-500/10 px-2.5 py-1 font-mono text-[12px] text-red-400"
                      >
                        <span>{domain}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomBlocklist((prev) =>
                              prev.filter((d) => d !== domain)
                            )
                          }
                          aria-label={`Remove ${domain}`}
                          className="rounded-full p-0.5 hover:bg-red-500/20 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <PolicyDomainSearch
              isHe={isHe}
              level={level}
              enabledCategories={enabledCategories}
              blockedServices={blockedServices}
              allowedServices={allowedServices}
              blockGoogleImages={blockGoogleImages}
              allowKosherTube={allowKosherTube}
              customBlocklist={customBlocklist}
              customAllowlist={customAllowlist}
              onAllowDomain={(domain) => {
                setCustomAllowlist((prev) => (prev.includes(domain) ? prev : [...prev, domain]));
                setCustomBlocklist((prev) => prev.filter((d) => d !== domain));
              }}
              onBlockDomain={(domain) => {
                setCustomBlocklist((prev) => (prev.includes(domain) ? prev : [...prev, domain]));
                setCustomAllowlist((prev) => prev.filter((d) => d !== domain));
              }}
            />
          </section>

          {/* Advanced settings — technical controls tucked away for a clean everyday view */}
          <section
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
              borderRadius: "var(--radius-card)",
            }}
            className="border"
          >
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              aria-controls="advanced-settings-panel"
              style={{ color: "var(--fg)" }}
              className="flex w-full cursor-pointer items-center justify-between gap-3 p-4 text-start select-none transition-colors hover:bg-[var(--bg-elev)]/60"
            >
              <span className="flex items-center gap-2.5">
                <SlidersHorizontal className="h-4 w-4 shrink-0" style={{ color: "var(--fg-muted)" }} />
                <span>
                  <span className="block text-[14px] font-semibold">
                    {isHe ? "הגדרות מתקדמות" : "Advanced settings"}
                  </span>
                  <span style={{ color: "var(--fg-dim)" }} className="block text-[12px] font-normal">
                    {isHe
                      ? "מצב סינון, קטגוריות, נעילת התקנות והתקנת Device Owner"
                      : "Filtering mode, categories, install lock & Device Owner setup"}
                  </span>
                </span>
              </span>
              <span
                style={{
                  backgroundColor: "var(--bg-elev)",
                  borderColor: "var(--border)",
                  color: "var(--fg-muted)",
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${advancedOpen ? "rotate-180" : ""}`}
                />
              </span>
            </button>

            {advancedOpen && (
              <div id="advanced-settings-panel" className="space-y-6 border-t border-[var(--border)] p-4 sm:p-5">
                {/* Detailed level comparison (includes Essential Safety) */}
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setLevelDetailsOpen((v) => !v)}
                    aria-expanded={levelDetailsOpen}
                    style={{ color: "var(--fg)" }}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 text-start text-[13.5px] font-semibold select-none"
                  >
                    <span>{isHe ? "השוואת רמות הגנה מפורטת" : "Detailed protection level comparison"}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${levelDetailsOpen ? "rotate-180" : ""}`}
                      style={{ color: "var(--fg-muted)" }}
                    />
                  </button>
                  {levelDetailsOpen && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {levels.map((item) => {
                        const active = level === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectLevel(item.id)}
                            aria-pressed={active}
                            style={{
                              backgroundColor: active ? "var(--brand-soft)" : "var(--bg-elev)",
                              borderColor: active ? "var(--brand)" : "var(--border)",
                              borderRadius: "var(--radius-control)",
                            }}
                            className="flex flex-col justify-between border p-4 text-start transition-all cursor-pointer"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span style={{ color: "var(--fg)" }} className="text-[14.5px] font-semibold">
                                  {isHe ? item.titleHe : item.titleEn}
                                </span>
                                {active && (
                                  <span
                                    style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                                  >
                                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                                  </span>
                                )}
                              </div>
                              <p style={{ color: "var(--fg-muted)" }} className="mt-1 text-[12.5px] leading-relaxed">
                                {isHe ? item.descHe : item.descEn}
                              </p>
                              <ul style={{ color: "var(--fg-dim)" }} className="mt-2 space-y-0.5 text-[12px]">
                                {(isHe ? item.bulletsHe : item.bulletsEn).map((b) => (
                                  <li key={b}>• {b}</li>
                                ))}
                              </ul>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Raw category checkboxes */}
                <fieldset className="space-y-2.5">
                  <legend style={{ color: "var(--fg)" }} className="text-[13.5px] font-semibold">
                    {isHe ? "קטגוריות חסימה" : "Blocking categories"}
                  </legend>
                  <p style={{ color: "var(--fg-dim)" }} className="text-[12px]">
                    {isHe
                      ? "קטגוריות שמסומנות \"כלול ברמה\" נקבעות לפי רמת ההגנה. שירות או אתר שהתרתם ידנית גובר על כל קטגוריה."
                      : "Categories marked \"Included in level\" come from the protection level. A manually allowed service or site beats every category."}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {CATEGORY_LABELS.map((cat) => {
                      const inBaseline = baselineCategorySet.has(cat.id);
                      const checked = inBaseline || enabledCategories.includes(cat.id);
                      return (
                        <label
                          key={cat.id}
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            borderColor: checked ? "var(--brand)" : "var(--border)",
                            opacity: inBaseline ? 0.85 : 1,
                          }}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12.5px] ${
                            inBaseline ? "cursor-not-allowed" : "cursor-pointer"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={inBaseline}
                              onChange={() => handleToggleCategory(cat.id)}
                              className="h-4 w-4 accent-[var(--brand)]"
                            />
                            <span style={{ color: "var(--fg)" }}>{isHe ? cat.he : cat.en}</span>
                          </span>
                          {inBaseline && (
                            <span style={{ color: "var(--fg-dim)" }} className="text-[11px]">
                              {isHe ? "כלול ברמה" : "Included in level"}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {/* App-install lock */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={hideAppStore}
                  onClick={() => setHideAppStore((v) => !v)}
                  style={{ borderRadius: "var(--radius-control)", backgroundColor: "var(--bg-subtle)" }}
                  className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-start cursor-pointer"
                >
                  <div>
                    <div style={{ color: "var(--fg)" }} className="text-[13.5px] font-medium">
                      {isHe ? "נעילת התקנת אפליקציות חדשות" : "Lock new app installs"}
                    </div>
                    <div style={{ color: "var(--fg-muted)" }} className="mt-0.5 text-[12px]">
                      {isHe
                        ? "חוסם את חנויות האפליקציות כברירת מחדל. אם התרתם את \"חנות Play\" בשלב 2 — ההיתר שלכם גובר."
                        : "Blocks app stores by default. If you allowed \"Play Store\" in step 2, your choice wins."}
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: hideAppStore ? "var(--brand)" : "var(--dot)" }}
                    className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      hideAppStore ? "justify-end" : "justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
                  </span>
                </button>

                {/* Filtering mode: local on-device vs cloud proxy */}
                <FilteringModeSelector
                  isHe={isHe}
                  filteringMode={filteringMode}
                  customProxyUrl={customProxyUrl}
                  onChangeMode={setFilteringMode}
                  onChangeCustomProxyUrl={setCustomProxyUrl}
                />

                {/* Android install + Zero-Touch Device Owner QR (after first sync) */}
                {device.platform === "android" && device.lastSyncedAt && <AndroidSetupBanner isHe={isHe} />}
              </div>
            )}
          </section>

          {/* Emergency Network Reset, SHA-256 Trust Badge & SmartScreen Card (Windows) */}
          {device.platform === "windows" && (
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-card)",
              }}
              className="space-y-4 border p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-xl space-y-1.5">
                  <div
                    className="flex items-center gap-2 text-[14.5px] font-semibold"
                    style={{ color: "var(--fg)" }}
                  >
                    <LifeBuoy className="h-4 w-4" style={{ color: "var(--brand)" }} />
                    <span>
                      {isHe
                        ? "מתקין Windows, אימות SHA-256 ואיפוס חירום"
                        : "Windows Installer, SHA-256 Trust & Emergency Reset"}
                    </span>
                  </div>
                  <p
                    style={{ color: "var(--fg-muted)" }}
                    className="text-[13px] leading-relaxed"
                  >
                    {isHe
                      ? "למקרה של תקלת רשת: ב-Shomer.exe, באייקון שורת המשימות ובתפריט התחלה (Emergency Network Reset) קיים כפתור איפוס בלחיצה אחת שמחזיר DHCP DNS, מסיר חוקי חומת אש ומנקה מטמון DNS."
                      : "For guaranteed connectivity: Shomer.exe, the System Tray menu, and the Start Menu shortcut (--emergency-reset) include a 1-click Emergency Network Reset that restores DHCP DNS, clears Shomer firewall rules, and flushes DNS."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={WINDOWS_INSTALLER_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="t3-btn-primary inline-flex shrink-0 items-center gap-2 px-4 py-2 text-[13px]"
                  >
                    <Download className="h-4 w-4" />
                    <span>ShomerSetup.exe</span>
                  </a>
                  <a
                    href="/downloads/Reset-ShomerNetwork.ps1"
                    download="Reset-ShomerNetwork.ps1"
                    className="t3-btn-ghost inline-flex shrink-0 items-center gap-2 px-4 py-2 text-[13px]"
                  >
                    <Download className="h-4 w-4" />
                    <span>Reset-ShomerNetwork.ps1</span>
                  </a>
                </div>
              </div>

              {/* SHA-256 Verification Badge + SmartScreen Reassurance */}
              <div
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-control)",
                }}
                className="space-y-2 border px-4 py-3 text-[12.5px]"
              >
                {windowsRelease?.sha256 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--ok)",
                        }}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>
                          SHA-256
                          {windowsRelease.version ? ` (v${windowsRelease.version})` : ""}
                        </span>
                      </span>
                      <code
                        dir="ltr"
                        style={{ color: "var(--fg)" }}
                        className="break-all font-mono text-[11.5px]"
                      >
                        {windowsRelease.sha256}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!windowsRelease.sha256) return;
                        void handleCopyText(windowsRelease.sha256, () => {
                          setCopiedSha(true);
                          setTimeout(() => setCopiedSha(false), 2000);
                        });
                      }}
                      className="t3-btn-ghost inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
                    >
                      {copiedSha ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedSha
                          ? isHe
                            ? "הועתק"
                            : "Copied"
                          : isHe
                            ? "העתק Hash"
                            : "Copy SHA-256"}
                      </span>
                    </button>
                  </div>
                )}
                <p style={{ color: "var(--fg-muted)" }} className="leading-relaxed">
                  <strong style={{ color: "var(--fg)" }}>
                    {isHe ? "הערת Windows SmartScreen: " : "Windows SmartScreen note: "}
                  </strong>
                  {isHe
                    ? 'מכיוון ששומר הוא פרויקט קוד פתוח חדש, ייתכן ש-Windows SmartScreen יציג התראת "מפרסם לא מוכר". לחץ "מידע נוסף" ← "הפעל בכל זאת" ואמת את חתימת ה-SHA-256 מול קובץ ההתקנה.'
                    : 'Because Shomer is a new open-source build, Windows SmartScreen may show an "Unknown publisher" notice. Click "More info" → "Run anyway", and verify the SHA-256 checksum against your downloaded installer.'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Massive Searchable App Catalog */}
      {tab === "apps" && (
        <AppsSelector
          isHe={isHe}
          allowedAppIds={allowedAppIds}
          onToggle={toggleApp}
          onResetBusiness={() =>
            setAllowedAppIds(
              ESSENTIAL_APPS.filter((a) => a.defaultBusiness).map((a) => a.id)
            )
          }
        />
      )}

      {/* Tab 3: Guardian Lock, Sharing & Remote Uninstall Control */}
      {tab === "lock" && (
        <div className="max-w-2xl space-y-7">
          <div
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
              borderRadius: "var(--radius-card)",
            }}
            className="border p-5"
          >
            <div
              className="flex items-center gap-2.5 text-[14.5px] font-semibold"
              style={{ color: "var(--fg)" }}
            >
              <Users className="h-4 w-4" style={{ color: "var(--brand)" }} />
              <span>
                {isHe
                  ? "איך עובדת ההגנה מפני עקיפה והסרה?"
                  : "How tamper-proof locking & sharing works"}
              </span>
            </div>
            <p
              style={{ color: "var(--fg-muted)" }}
              className="mt-2 text-[13.5px] leading-relaxed"
            >
              {isHe
                ? "כדי שברגע של חולשה (או אצל ילדים) אי אפשר יהיה פשוט למחוק את שומר או להנמיך את רמת ההגנה, אתם קובעים כאן מי שולט בשינויים: קוד שותף אצל חבר/הורה, או השהיית זמן של 48 שעות. כל שינוי נרשם ומסתנכרן אוטומטית למכשיר."
                : "To prevent impulsive removal or lowering protection, choose who controls changes here: a Guardian PIN held by a parent or trusted partner, or a 48-hour cooldown delay. Changes sync automatically to the device."}
            </p>
          </div>

          <div className="space-y-2.5">
            {(
              [
                {
                  id: "guardian_pin",
                  he: "נעילת קוד שותף / הורה (Guardian PIN)",
                  en: "Guardian PIN Lock",
                  subHe:
                    "הקוד נשמר אצל הורה או חבר קרוב. בלי הקוד אי אפשר להסיר את התוכנה, לפתוח אפליקציות חסומות או לשנות מסלול.",
                  subEn:
                    "Held by a parent or accountability partner. Required for any policy change or uninstallation.",
                },
                {
                  id: "time_delay",
                  he: "השהיית זמן חכמה (48 שעות)",
                  en: "Smart 48-Hour Time Delay",
                  subHe:
                    "למי שמתקין לעצמו בלי שותף — בקשת הסרה או הקלה בסינון תיכנס לתוקף רק אחרי 48 שעות, מה ששובר דחפים רגעיים.",
                  subEn:
                    "Perfect for self-control — any unlock request waits 48 hours before taking effect.",
                },
                {
                  id: "unlocked",
                  he: "מצב פתוח (ניהול חופשי)",
                  en: "Unlocked (Free Management)",
                  subHe:
                    "מתאים לבדיקה ראשונית או למחשב ביתי שבו ההורה הוא המשתמש היחיד.",
                  subEn:
                    "Best for initial setup or when you are the only person using the device.",
                },
              ] as const
            ).map((opt) => {
              const active = lockMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLockMode(opt.id)}
                  style={{
                    backgroundColor: active
                      ? "var(--brand-soft)"
                      : "var(--bg-card)",
                    borderColor: active ? "var(--brand)" : "var(--border)",
                    borderRadius: "var(--radius-card)",
                  }}
                  className="flex w-full items-start justify-between gap-3 border p-4 text-start transition-colors cursor-pointer"
                >
                  <div>
                    <div
                      style={{ color: "var(--fg)" }}
                      className="text-[14.5px] font-semibold"
                    >
                      {isHe ? opt.he : opt.en}
                    </div>
                    <div
                      style={{ color: "var(--fg-muted)" }}
                      className="mt-1 text-[13px] leading-relaxed"
                    >
                      {isHe ? opt.subHe : opt.subEn}
                    </div>
                  </div>
                  <Lock
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{
                      color: active ? "var(--brand)" : "var(--fg-dim)",
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Remote Install / Uninstall Control Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={allowRemoteUninstall}
            onClick={() => setAllowRemoteUninstall((v) => !v)}
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
              borderRadius: "var(--radius-card)",
            }}
            className="flex w-full items-center justify-between gap-4 border p-4 text-start transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <div>
              <div
                style={{ color: "var(--fg)" }}
                className="text-[14.5px] font-semibold"
              >
                {isHe
                  ? "אפשר הסרה של שומר מהמכשיר"
                  : "Allow uninstalling Shomer on this device"}
              </div>
              <div
                style={{ color: "var(--fg-muted)" }}
                className="mt-0.5 text-[13px]"
              >
                {allowRemoteUninstall
                  ? isHe
                    ? "כרגע מותר להסיר את התוכנה מהמכשיר (כבה כדי לנעול הסרה מרחוק)."
                    : "Uninstalling is currently permitted (turn off to remotely block uninstall)."
                  : isHe
                    ? "הסרה חסומה מרחוק — המשתמש במכשיר לא יכול למחוק את שומר."
                    : "Uninstall is remotely blocked — the device user cannot remove Shomer."}
              </div>
            </div>
            <span
              aria-hidden="true"
              style={{
                backgroundColor: allowRemoteUninstall
                  ? "var(--brand)"
                  : "var(--dot)",
              }}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                allowRemoteUninstall ? "justify-end" : "justify-start"
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
            </span>
          </button>

          {lockMode === "guardian_pin" && (
            <div>
              <label
                style={{ color: "var(--fg-muted)" }}
                className="mb-1.5 block text-[13px] font-medium"
              >
                {device.policy.hasGuardianPin
                  ? isHe
                    ? "החלף לקוד שותף חדש (אופציונלי)"
                    : "Set a new Guardian PIN (optional)"
                  : isHe
                    ? "הגדר קוד שותף חדש (לפחות 4 ספרות)"
                    : "Create Guardian PIN (at least 4 digits)"}
              </label>
              <input
                type="password"
                dir="ltr"
                value={newGuardianPin}
                onChange={(e) => setNewGuardianPin(e.target.value)}
                placeholder={isHe ? "למשל: 482910" : "e.g. 482910"}
                className="shomer-input w-full max-w-sm px-4 py-3 text-[14px]"
              />
            </div>
          )}

          {/* Emergency Network Reset Card in Lock/Safety Tab (Windows only) */}
          {device.platform === "windows" && (
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-card)",
              }}
              className="flex flex-wrap items-center justify-between gap-4 border p-4"
            >
              <div className="space-y-1">
                <div
                  className="flex items-center gap-2 text-[14px] font-semibold"
                  style={{ color: "var(--fg)" }}
                >
                  <LifeBuoy className="h-4 w-4" style={{ color: "var(--brand)" }} />
                  <span>
                    {isHe
                      ? "איפוס רשת לחירום (Windows)"
                      : "Emergency Network Reset (Windows)"}
                  </span>
                </div>
                <p style={{ color: "var(--fg-muted)" }} className="text-[12.5px]">
                  {isHe ? (
                    <>
                      זמין בלחיצה אחת מתוך Shomer.exe, תפריט התחלה (
                      <code dir="ltr" className="whitespace-nowrap">--emergency-reset</code>
                      ), או באמצעות הסקריפט העצמאי.
                    </>
                  ) : (
                    <>
                      Available 1-click in Shomer.exe, Start Menu (
                      <code dir="ltr" className="whitespace-nowrap">--emergency-reset</code>
                      ), or via the standalone script.
                    </>
                  )}
                </p>
              </div>
              <a
                href="/downloads/Reset-ShomerNetwork.ps1"
                download="Reset-ShomerNetwork.ps1"
                className="t3-btn-ghost inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 text-[12.5px]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Reset-ShomerNetwork.ps1</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Quiet Hours, Study Focus & Shabbat Schedules */}
      {tab === "schedules" && (
        <SchedulesPanel
          isHe={isHe}
          schedules={schedules}
          onChange={setSchedules}
        />
      )}

      {/* Compact Sticky Action Footer (hidden on read-only Analytics page) */}
      {tab !== "analytics" && (
      <div
        style={{
          borderTop: "1px solid var(--border)",
          backgroundColor: "var(--nav-bg)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
        }}
        className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 px-4 py-3 sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:border sm:px-5"
      >
        {statusMsg && (
          <div
            role={statusMsg.type === "err" ? "alert" : "status"}
            className="inline-flex items-center gap-2 text-[12.5px] font-medium sm:text-[13.5px]"
            style={{
              color: statusMsg.type === "ok" ? "var(--ok)" : "#f87171",
            }}
          >
            {statusMsg.type === "err" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span className="leading-snug">{statusMsg.text}</span>
          </div>
        )}
        <button
          data-tour="save-policy"
          type="button"
          disabled={saving}
          onClick={handleSaveClick}
          className="t3-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-2.5 text-[14px] cursor-pointer disabled:opacity-60 sm:ms-auto sm:w-auto sm:py-3"
        >
          <Save className="h-4 w-4" />
          <span>
            {saving
              ? isHe
                ? "שומר..."
                : "Saving..."
              : isHe
                ? "שמור וסנכרן למכשיר"
                : "Save & sync"}
          </span>
        </button>
      </div>
      )}

      {/* Guardian PIN Verification Modal (for Policy Save & Re-Pair Code) */}
      <Modal
        open={pinModalAction !== null}
        onClose={() => {
          if (!saving && !pairLoading) {
            setPinModalAction(null);
            setPinModalError(null);
          }
        }}
        dir={dir}
        title={isHe ? "אימות קוד שותף (Guardian PIN)" : "Verify Guardian PIN"}
        subtitle={
          pinModalAction === "pair"
            ? isHe
              ? `המכשיר הזה נעול בפני חיבור מחדש. הזן את קוד השותף כדי ליצור קוד חיבור${isDemo ? " (קוד הדמו: 482910)" : ""}.`
              : `This device is protected by Guardian Lock. Enter your PIN to generate a pairing code${isDemo ? " (Demo PIN: 482910)" : ""}.`
            : isHe
              ? `המכשיר הזה נעול בפני שינויים. הזן את קוד השותף כדי לאשר ולשמור את ההגדרות${isDemo ? " (קוד הדמו: 482910)" : ""}.`
              : `This device is protected by Guardian Lock. Enter your PIN to authorize changes${isDemo ? " (Demo PIN: 482910)" : ""}.`
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pinModalAction === "pair") {
              void executeGeneratePairCode(verifyPin);
            } else {
              void executeSave(verifyPin);
            }
          }}
          className="space-y-4"
        >
          <input
            type="password"
            dir="ltr"
            inputMode="numeric"
            autoFocus
            required
            value={verifyPin}
            onChange={(e) => setVerifyPin(e.target.value)}
            placeholder={isHe ? "הזן קוד שותף..." : "Enter Guardian PIN..."}
            className="shomer-input w-full px-4 py-3 text-start text-[15px]"
          />
          {pinModalError && (
            <p role="alert" className="text-[13px] text-red-400">
              {pinModalError}
            </p>
          )}
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving || pairLoading}
              onClick={() => {
                setPinModalAction(null);
                setPinModalError(null);
              }}
              className="t3-btn-ghost px-4 py-2 text-[13px] cursor-pointer disabled:opacity-50"
            >
              {isHe ? "ביטול" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={saving || pairLoading}
              className="t3-btn-primary px-5 py-2 text-[13px] cursor-pointer disabled:opacity-60"
            >
              {pinModalAction === "pair"
                ? isHe
                  ? "אשר וצור קוד"
                  : "Verify & Generate"
                : isHe
                  ? "אשר ושמור"
                  : "Verify & Save"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Pairing Code Modal */}
      <Modal
        open={Boolean(pairCodeModal)}
        onClose={() => setPairCodeModal(null)}
        dir={dir}
        title={
          isHe
            ? `קוד חיבור עבור ${device.name}`
            : `Pairing code for ${device.name}`
        }
        subtitle={
          isHe
            ? "הדבק את הקוד באפליקציית שומר במחשב או בטלפון (טאב 'קוד חיבור'). הקוד תקף ל-15 דקות."
            : "Paste this code in the Shomer app (Pairing Code tab). Valid for 15 minutes."
        }
      >
        <div className="space-y-4">
          <div
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border)",
            }}
            className="flex items-center justify-between rounded-2xl border px-5 py-4"
          >
            <span
              dir="ltr"
              style={{ color: "var(--brand)" }}
              className="font-mono text-2xl font-bold tracking-[0.12em]"
            >
              {pairCodeModal}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="t3-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[13px] cursor-pointer"
            >
              {copiedCode ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>
                {copiedCode
                  ? isHe
                    ? "הועתק!"
                    : "Copied!"
                  : isHe
                    ? "העתק קוד"
                    : "Copy"}
              </span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Device Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => {
          if (!deleting) {
            setDeleteModalOpen(false);
            setDeleteError(null);
          }
        }}
        dir={dir}
        title={
          isHe
            ? `מחיקת המכשיר "${device.name}"`
            : `Remove "${device.name}"`
        }
        subtitle={
          isGuardianLocked
            ? isHe
              ? `המכשיר נעול בקוד שותף. הזן את קוד השותף כדי לנתק ולמחוק את המכשיר מהחשבון${isDemo ? " (קוד הדמו: 482910)" : ""}.`
              : `This device is protected by Guardian PIN. Enter your PIN to disconnect and remove it${isDemo ? " (Demo PIN: 482910)" : ""}.`
            : isHe
              ? "פעולה זו תנתק רק את המכשיר הזה מהחשבון המשפחתי ותבטל את טוקן הסנכרון שלו. לא ניתן למחוק יותר ממכשיר אחד בפעולה זו."
              : "This disconnects only this single device from your family account and revokes its sync token."
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleConfirmDelete();
          }}
          className="space-y-4"
        >
          {isGuardianLocked && (
            <input
              type="password"
              dir="ltr"
              inputMode="numeric"
              autoFocus
              required
              value={deletePin}
              onChange={(e) => setDeletePin(e.target.value)}
              placeholder={isHe ? "הזן קוד שותף..." : "Enter Guardian PIN..."}
              className="shomer-input w-full px-4 py-3 text-start text-[15px]"
            />
          )}

          {deleteError && (
            <p role="alert" className="text-[13px] text-red-400">
              {deleteError}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setDeleteModalOpen(false);
                setDeleteError(null);
              }}
              className="t3-btn-ghost px-4 py-2 text-[13px] cursor-pointer disabled:opacity-50"
            >
              {isHe ? "ביטול" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={deleting}
              className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {deleting
                  ? isHe
                    ? "מוחק..."
                    : "Removing..."
                  : isHe
                    ? "אשר מחיקה"
                    : "Confirm Remove"}
              </span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
