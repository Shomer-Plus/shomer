"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ChevronDown, Download, QrCode, Smartphone, X } from "lucide-react";
import {
  ANDROID_APK_CHECKSUM_BASE64URL,
  ANDROID_APK_URL,
} from "@/lib/downloads";
import { serializeAndroidDeviceOwnerQr } from "@/lib/domain/device-owner-qr";

interface AndroidSetupBannerProps {
  isHe: boolean;
}

export function AndroidSetupBanner({ isHe }: AndroidSetupBannerProps) {
  const [open, setOpen] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!showQr || qrDataUrl) return;
    let active = true;
    const payload = serializeAndroidDeviceOwnerQr(
      ANDROID_APK_URL,
      ANDROID_APK_CHECKSUM_BASE64URL
    );
    void QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    }).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [showQr, qrDataUrl]);

  return (
    <div
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-control)",
      }}
      className="border text-[13px] transition-colors"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{ color: "var(--fg)" }}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-start font-semibold select-none transition-colors hover:bg-[var(--bg-elev)]/60"
      >
        <span className="flex items-center gap-2">
          <Smartphone
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--brand)" }}
          />
          <span>
            {isHe
              ? "מדריך קצר להתקנה והפעלה באנדרואיד (כולל QR להתקנה אוטומטית)"
              : "Quick Android Install & Zero-Touch QR Guide"}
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
            className={`h-4 w-4 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="space-y-3 border-t border-[var(--border)] px-4 py-3">
            <p style={{ color: "var(--fg-muted)" }} className="leading-relaxed">
              {isHe
                ? "1. הורידו והתקינו את האפליקציה (אם מופיעה הודעת Play Protect לחצו «פרטים נוספים» ← «להתקין בכל זאת»). 2. פתחו את שומר+, התחברו ועקבו אחרי אשף ההפעלה המודרך — מכאן כל שינוי באתר מסונכרן אוטומטית ונאכף גם ללא אינטרנט."
                : "1. Download & install the APK (if Play Protect appears, tap More details → Install anyway). 2. Open Shomer+, sign in, and follow the auto-advancing Guided Setup Wizard — all dashboard changes sync automatically and enforce even offline."}
            </p>
            <p
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border)",
                color: "var(--fg-muted)",
              }}
              className="rounded-lg border px-3 py-2 text-[12px] leading-relaxed"
            >
              <strong style={{ color: "var(--fg)" }}>
                {isHe ? "אנדרואיד לעומת אפל (iOS): " : "Android vs. Apple (iOS): "}
              </strong>
              {isHe
                ? "באנדרואיד שומר+ שולט ברמת המערכת — חוסם פתיחת אפליקציות וחנויות אפליקציות גם אופליין, מגן מפני הסרה ומסנן ערוצי וואטסאפ ודפדפנים. במכשירי Apple (iOS) המערכת של אפל חוסמת אפליקציות צד ג' מלנעול אפליקציות אחרות או את ה-App Store ללא מצב Supervised (MDM), ולכן באייפון הסינון פועל באמצעות פרופיל DNS מוצפן."
                : "On Android, Shomer+ enforces at the OS level — offline app & Play Store lock, anti-tamper uninstall protection, WhatsApp Channel Guard, and browser filtering. On standard Apple iOS, OS sandboxing restricts third-party app/App Store locking (requires Supervised MDM), so iOS protection runs via encrypted DNS profile."}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={ANDROID_APK_URL}
                style={{
                  backgroundColor: "var(--brand-soft)",
                  borderColor: "var(--brand)",
                  color: "var(--brand)",
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-opacity hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                {isHe
                  ? "הורדת גרסה מלאה לאנדרואיד (APK)"
                  : "Download Full Android APK"}
              </a>

              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                style={{
                  backgroundColor: "var(--bg-elev)",
                  borderColor: "var(--border)",
                  color: "var(--fg)",
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-opacity hover:opacity-90"
              >
                {showQr ? <X className="h-3.5 w-3.5" /> : <QrCode className="h-3.5 w-3.5" />}
                {showQr
                  ? isHe
                    ? "הסתר קוד QR"
                    : "Hide QR Code"
                  : isHe
                    ? "קוד QR להתקנה אוטומטית מלאה (Device Owner)"
                    : "Zero-Touch Device Owner QR"}
              </button>
            </div>

            {showQr && (
              <div
                style={{
                  backgroundColor: "var(--bg-elev)",
                  borderColor: "var(--border)",
                }}
                className="mt-2 flex flex-col items-center gap-3 rounded-xl border p-4 text-center sm:flex-row sm:text-start"
              >
                <div className="shrink-0 overflow-hidden rounded-lg bg-white p-2 shadow-sm">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrDataUrl}
                      alt={
                        isHe
                          ? "קוד QR להתקנה אוטומטית של שומר+ כ-Device Owner"
                          : "Shomer+ Android Device Owner Provisioning QR Code"
                      }
                      width={180}
                      height={180}
                      className="h-[180px] w-[180px]"
                    />
                  ) : (
                    <div className="flex h-[180px] w-[180px] items-center justify-center text-xs text-slate-500">
                      {isHe ? "מייצר QR..." : "Generating QR..."}
                    </div>
                  )}
                </div>
                <div className="space-y-1.5 text-[12.5px]">
                  <div style={{ color: "var(--fg)" }} className="font-semibold">
                    {isHe
                      ? "התקנה אפס־נגיעות למכשיר חדש / טלפון לילד (Device Owner)"
                      : "Zero-Touch Install for New / Kid Devices (Device Owner)"}
                  </div>
                  <p style={{ color: "var(--fg-muted)" }} className="leading-relaxed">
                    {isHe
                      ? "1. במכשיר אנדרואיד חדש (או לאחר איפוס להגדרות יצרן), הקישו 6 פעמים על מסך הפתיחה («ברוכים הבאים»). 2. חברו ל-Wi-Fi וסרקו את קוד ה-QR הזה. 3. שומר+ יותקן אוטומטית כ-Device Owner — מפעיל סינון DNS/VPN נקי (ללא תעודות CA), מעלים את Play Store ו-GetApps ומונע הסרה בלי אף הגדרה ידנית."
                      : "1. On a new or factory-reset Android phone, tap 6 times on the Welcome screen. 2. Connect to Wi-Fi and scan this QR code. 3. Shomer+ installs silently as Device Owner — enabling clean DNS/VPN protection (zero CA certs), hiding Play Store & GetApps, and locking uninstall with zero manual settings."}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
