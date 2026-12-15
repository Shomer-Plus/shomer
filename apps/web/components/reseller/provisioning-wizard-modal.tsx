"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Laptop,
  QrCode,
  Radio,
  Shield,
  ShieldCheck,
  Smartphone,
  Terminal,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { QrCodeCard } from "@/components/ui/qr-code";
import { WINDOWS_INSTALLER_URL } from "@/lib/downloads";
import type { ProvisioningSessionDto } from "./provisioning-panel";

interface ProvisioningWizardModalProps {
  open: boolean;
  onClose: () => void;
  isHe: boolean;
  session: ProvisioningSessionDto | null;
  rawToken: string;
  qrValue: string;
  adbCommand: string;
  qrPayloadJson: string | null;
  onRefreshStatus: () => Promise<void>;
}

function formatCountdown(secondsLeft: number): string {
  const s = Math.max(0, Math.floor(secondsLeft));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function ProvisioningWizardModal({
  open,
  onClose,
  isHe,
  session,
  rawToken,
  qrValue,
  adbCommand,
  qrPayloadJson,
  onRefreshStatus,
}: ProvisioningWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(1800);

  const dir = isHe ? "rtl" : "ltr";
  const NextArrow = isHe ? ArrowLeft : ArrowRight;

  // Live 30-minute countdown timer
  useEffect(() => {
    if (!open || !session) return;
    const update = () => {
      const diff = (Date.parse(session.expiresAt) - Date.now()) / 1000;
      setSecondsLeft(Number.isFinite(diff) ? Math.max(0, diff) : 1800);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [open, session]);

  // Live enrollment status polling on Step 3
  useEffect(() => {
    if (!open || step !== 3 || !session || session.status === "enrolled") return;
    const id = window.setInterval(() => {
      void onRefreshStatus();
    }, 3500);
    return () => window.clearInterval(id);
  }, [open, step, session, onRefreshStatus]);

  if (!session) return null;

  const isEnrolled = session.status === "enrolled";
  const isAndroid = session.platform === "android_device_owner";
  const isIos = session.platform === "ios_supervised";
  const isWindows = session.platform === "windows";

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleClose = () => {
    setStep(1);
    setShowAdvanced(false);
    onClose();
  };

  const stepsMeta = [
    { id: 1 as const, labelHe: "1. הכנת המכשיר", labelEn: "1. Prepare Device" },
    {
      id: 2 as const,
      labelHe: isWindows ? "2. התקנה וקוד" : "2. סריקת QR",
      labelEn: isWindows ? "2. Install & Code" : "2. Scan QR",
    },
    { id: 3 as const, labelHe: "3. אימות חי", labelEn: "3. Live Verify" },
  ];

  const PlatformIcon = isAndroid ? Smartphone : isIos ? Shield : Laptop;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      dir={dir}
      title={
        isHe
          ? `אשף התקנה — ${session.deviceName}`
          : `Setup Wizard — ${session.deviceName}`
      }
      subtitle={
        isHe
          ? "3 שלבים מהירים וקלילים — בלי שום ידע טכני"
          : "3 quick guided steps — zero technical skills needed"
      }
    >
      <div className="space-y-5">
        {/* Interactive 3-Step Pill Bar */}
        <div
          className="grid grid-cols-3 gap-1.5 rounded-xl p-1"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        >
          {stepsMeta.map((s) => {
            const active = step === s.id;
            const completed = step > s.id || (s.id === 3 && isEnrolled);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12px] font-semibold transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--bg-elev)" : "transparent",
                  color: active
                    ? "var(--fg)"
                    : completed
                      ? "var(--brand)"
                      : "var(--fg-dim)",
                  boxShadow: active ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
                }}
              >
                {completed && !active && (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">{isHe ? s.labelHe : s.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Animated Step Content */}
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              <div
                className="flex flex-col items-center rounded-2xl border p-6 text-center"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                }}
              >
                <div
                  className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                    boxShadow: "0 0 28px rgba(16, 185, 129, 0.22)",
                  }}
                >
                  <PlatformIcon className="h-7 w-7" />
                </div>

                <h3
                  className="text-[16.5px] font-semibold"
                  style={{ color: "var(--fg)" }}
                >
                  {isAndroid
                    ? isHe
                      ? "הדלק את הטלפון והקש 6 פעמים על המסך"
                      : "Turn on the phone & tap the screen 6 times"
                    : isIos
                      ? isHe
                        ? "הכן את האייפון של הלקוח לסריקה"
                        : "Get the customer's iPhone ready"
                      : isHe
                        ? "הורד את מתקין שומר+ למחשב"
                        : "Download the Shomer+ Windows Installer"}
                </h3>

                <p
                  className="mt-2 max-w-sm text-[13.5px] leading-relaxed"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {isAndroid
                    ? isHe
                      ? "במסך 'ברוכים הבאים' של טלפון חדש (או לאחר איפוס יצרן), הקש 6 פעמים רצוף על מקום ריק — תיפתח אוטומטית מצלמת סריקת ה-QR."
                      : "On the Welcome screen of a new or factory-reset Android phone, tap 6 times rapidly to launch the built-in QR scanner."
                    : isIos
                      ? isHe
                        ? "פתח את אפליקציית המצלמה הרגילה באייפון והכן את המכשיר לחיבור ל-Wi-Fi."
                        : "Open the standard Camera app on the iPhone and make sure it is connected to Wi-Fi."
                      : isHe
                        ? "הורד את קובץ ההתקנה הרשמי והפעל אותו על מחשב הלקוח. בשלב הבא תקבל קוד חיבור מהיר להדבקה."
                        : "Download and run the official installer on the Windows PC. Next, you'll get a quick activation code to paste."}
                </p>

                {isWindows && (
                  <a
                    href={WINDOWS_INSTALLER_URL}
                    download
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--fg)",
                      backgroundColor: "var(--bg-elev)",
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold hover:bg-[var(--bg-subtle)]"
                  >
                    <Download className="h-4 w-4" style={{ color: "var(--brand)" }} />
                    <span>{isHe ? "הורד ShomerSetup.exe" : "Download ShomerSetup.exe"}</span>
                  </a>
                )}
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  style={{
                    backgroundColor: "var(--inv-bg)",
                    color: "var(--inv-fg)",
                    borderRadius: "var(--radius-btn)",
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <span>
                    {isWindows
                      ? isHe
                        ? "התקנתי — הצג קוד חיבור"
                        : "Installed — Show Code"
                      : isHe
                        ? "הטלפון מוכן — הצג קוד QR"
                        : "Phone Ready — Show QR"}
                  </span>
                  <NextArrow className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div
                className="flex flex-col items-center rounded-2xl border p-5 text-center"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                }}
              >
                {/* Live Countdown Pill */}
                <div
                  className="mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                  }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    {isHe ? "תוקף הקוד:" : "Expires in:"}{" "}
                    <span dir="ltr" className="font-mono">
                      {formatCountdown(secondsLeft)}
                    </span>
                  </span>
                </div>

                {!isWindows ? (
                  <QrCodeCard
                    value={qrValue}
                    size={210}
                    caption={
                      isHe
                        ? "כוון את מצלמת הטלפון אל הקוד"
                        : "Point the phone camera at this QR code"
                    }
                  />
                ) : (
                  <div className="my-4 space-y-2">
                    <p className="text-[13px]" style={{ color: "var(--fg-muted)" }}>
                      {isHe
                        ? "לחץ להעתקת קוד ההפעלה והדבק באפליקציית שומר+ במחשב:"
                        : "Click to copy the activation code and paste it in Shomer+:"}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => copyText("token", rawToken)}
                  style={{
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                    backgroundColor: "var(--bg-elev)",
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[12.5px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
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

              {/* Collapsed Advanced Options for Technicians Only */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  style={{ color: "var(--fg-dim)" }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium hover:text-[var(--fg)] cursor-pointer"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
                  />
                  <span>
                    {isHe
                      ? "אפשרויות מתקדמות לטכנאים (כבל USB / JSON)"
                      : "Advanced technician options (USB ADB / JSON)"}
                  </span>
                </button>

                {showAdvanced && (
                  <div className="mt-2.5 space-y-2.5">
                    {isAndroid && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11.5px]" style={{ color: "var(--fg-muted)" }}>
                          <span className="inline-flex items-center gap-1">
                            <Terminal className="h-3 w-3" style={{ color: "var(--brand)" }} />
                            USB ADB:
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText("adb", adbCommand)}
                            className="underline cursor-pointer"
                          >
                            {copiedKey === "adb" ? (isHe ? "הועתק" : "Copied") : isHe ? "העתק" : "Copy"}
                          </button>
                        </div>
                        <code
                          dir="ltr"
                          style={{ backgroundColor: "var(--bg-card)", color: "var(--fg)" }}
                          className="block overflow-x-auto rounded-lg border px-3 py-2 text-[11px] font-mono"
                        >
                          {adbCommand}
                        </code>
                      </div>
                    )}
                    {qrPayloadJson && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11.5px]" style={{ color: "var(--fg-muted)" }}>
                          <span className="inline-flex items-center gap-1">
                            <QrCode className="h-3 w-3" style={{ color: "var(--brand)" }} />
                            QR JSON:
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText("qr", qrPayloadJson)}
                            className="underline cursor-pointer"
                          >
                            {copiedKey === "qr" ? (isHe ? "הועתק" : "Copied") : isHe ? "העתק JSON" : "Copy JSON"}
                          </button>
                        </div>
                        <pre
                          dir="ltr"
                          style={{ backgroundColor: "var(--bg-card)", color: "var(--fg-muted)" }}
                          className="max-h-28 overflow-auto rounded-lg border p-2.5 text-[10.5px] font-mono"
                        >
                          {qrPayloadJson}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
                  className="rounded-full border px-4 py-2 text-[12.5px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {isHe ? "הקודם" : "Back"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  style={{
                    backgroundColor: "var(--inv-bg)",
                    color: "var(--inv-fg)",
                    borderRadius: "var(--radius-btn)",
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <span>
                    {isHe ? "סרקתי! בדוק חיבור חי" : "Scanned! Check Connection"}
                  </span>
                  <NextArrow className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              <div
                className="flex flex-col items-center rounded-2xl border p-7 text-center"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: isEnrolled ? "var(--brand)" : "var(--border)",
                }}
              >
                {isEnrolled ? (
                  <>
                    <div
                      className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand)",
                      }}
                    >
                      <ShieldCheck className="h-8 w-8" />
                    </div>
                    <h3 className="text-[17px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? "המכשיר מחובר ומוגן בהצלחה!" : "Device Enrolled & Protected!"}
                    </h3>
                    <p className="mt-2 max-w-sm text-[13.5px]" style={{ color: "var(--fg-muted)" }}>
                      {isHe
                        ? `${session.deviceName} מסונכרן כעת לחשבון הלקוח וההגנה פעילה באופן מלא.`
                        : `${session.deviceName} is now synced to the customer's account with active protection.`}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="relative mb-4 flex h-16 w-16 items-center justify-center">
                      <span
                        className="absolute inset-0 animate-ping rounded-full opacity-25"
                        style={{ backgroundColor: "var(--brand)" }}
                      />
                      <span
                        className="relative inline-flex h-14 w-14 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand)",
                        }}
                      >
                        <Radio className="h-7 w-7" />
                      </span>
                    </div>
                    <h3 className="text-[16.5px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? "ממתין לסנכרון המכשיר..." : "Waiting for Device to Sync..."}
                    </h3>
                    <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                      {isHe
                        ? "ברגע שההתקנה על המכשיר תסתיים (כ-1–2 דקות), המסך הזה יתעדכן אוטומטית. אפשר גם לסגור — החיבור יושלם ברקע."
                        : "As soon as setup finishes on the device (~1–2 min), this screen updates automatically. You can safely close and let it finish in the background."}
                    </p>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                {!isEnrolled ? (
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
                    className="rounded-full border px-4 py-2 text-[12.5px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {isHe ? "חזור לקוד QR" : "Back to QR"}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  style={{
                    backgroundColor: "var(--inv-bg)",
                    color: "var(--inv-fg)",
                    borderRadius: "var(--radius-btn)",
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-[13.5px] font-semibold hover:opacity-90 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isEnrolled
                      ? isHe
                        ? "סיום"
                        : "Done"
                      : isHe
                        ? "סגור — המשך ברקע"
                        : "Close — Continue in Background"}
                  </span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
