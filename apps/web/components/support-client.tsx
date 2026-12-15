"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Copy,
  Heart,
  Server,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

const BIT_PHONE = process.env.NEXT_PUBLIC_BIT_PHONE ?? "";
const BIT_URL = process.env.NEXT_PUBLIC_BIT_URL ?? "";
const PAYBOX_URL = process.env.NEXT_PUBLIC_PAYBOX_URL ?? "";

export function SupportClient() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";
  const Arrow = isHe ? ArrowLeft : ArrowRight;
  const [copiedBit, setCopiedBit] = useState(false);

  const copyBitPhone = async () => {
    if (!BIT_PHONE) return;
    try {
      await navigator.clipboard.writeText(BIT_PHONE);
      setCopiedBit(true);
      window.setTimeout(() => setCopiedBit(false), 2000);
    } catch {}
  };

  const fundingItems = isHe
    ? [
        {
          icon: Server,
          title: "שרתים זמינים 24/7 (אפס המתנה)",
          body: "מימון שרתי ענן ומסד נתונים מהיר כדי שהדשבורד ופורטל החנויות ייפתחו בשנייה בכל שעה.",
        },
        {
          icon: ShieldCheck,
          title: "תעודות חתימה רשמיות (Apple ו-Windows)",
          body: "תעודת Apple Developer להפעלת MDM מלא באייפון ותעודת חתימה ל-Windows ללא אזהרות SmartScreen.",
        },
        {
          icon: Smartphone,
          title: "מחקר, בדיקות ותחזוקת רשימות סינון",
          body: "עדכון שוטף של רשימות החסימה, רשימת אתרי החובה הישראליים ותמיכה בגרסאות Android ו-iOS חדשות.",
        },
      ]
    : [
        {
          icon: Server,
          title: "Always-On 24/7 Infrastructure",
          body: "Dedicated servers and fast Postgres hosting so the dashboard and reseller portal load instantly anytime.",
        },
        {
          icon: ShieldCheck,
          title: "Official Apple & Windows Code Signing",
          body: "Apple Developer APNs certificates for full Supervised iPhone MDM and Windows code signing certificates.",
        },
        {
          icon: Smartphone,
          title: "Ongoing Filter Lists & OS Compatibility",
          body: "Continuous maintenance of blocklists, Israeli essential allowlists, and compatibility with new Android & iOS releases.",
        },
      ];

  return (
    <div dir={dir} className="mx-auto max-w-[960px] px-5 py-14 sm:px-8 sm:py-20">
      {/* Humble, Dignified Header */}
      <div className="mx-auto max-w-2xl text-center">
        <div
          className="mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[12px] font-semibold"
          style={{
            backgroundColor: "var(--brand-soft)",
            borderColor: "rgba(16, 185, 129, 0.25)",
            color: "var(--brand)",
          }}
        >
          <Heart className="h-3.5 w-3.5" />
          <span>{isHe ? "100% חינם וקוד פתוח לזיכוי הרבים" : "100% Free & Open Source"}</span>
        </div>

        <h1
          style={{ color: "var(--fg)", letterSpacing: "-0.03em" }}
          className="text-3xl font-semibold leading-tight sm:text-4xl"
        >
          {isHe
            ? "תמיכה בפיתוח ובתשתית של שומר+"
            : "Support Shomer+ Infrastructure & Development"}
        </h1>

        <p
          style={{ color: "var(--fg-muted)" }}
          className="mt-4 text-[15.5px] leading-relaxed"
        >
          {isHe
            ? "שומר+ היה ותמיד יישאר חינמי לשימוש אישי ומשפחתי — בלי מנוי חובה, בלי פרסומות ובלי מכירת מידע. תרומה היא רשות מלאה בלבד, ומסייעת להחזיק את המערכת באוויר ולקדם הגנה איכותית לכל מי שצריך."
            : "Shomer+ is and will always remain free for personal and family use — no mandatory subscriptions, no ads, and no data harvesting. Contributions are completely optional and directly fund infrastructure and official platform certificates."}
        </p>
      </div>

      {/* Transparent Breakdown: Where Support Goes */}
      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        {fundingItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border)",
                borderRadius: "var(--radius-card)",
              }}
              className="border p-5"
            >
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl"
                style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <h2
                className="mt-3.5 text-[15px] font-semibold"
                style={{ color: "var(--fg)" }}
              >
                {item.title}
              </h2>
              <p
                className="mt-1.5 text-[13px] leading-relaxed"
                style={{ color: "var(--fg-muted)" }}
              >
                {item.body}
              </p>
            </div>
          );
        })}
      </div>

      {/* Ways to Support — Bit / PayBox + Open-Source GitHub */}
      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        {/* Direct Contribution Card (Bit / PayBox) */}
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-strong)",
            borderRadius: "var(--radius-card)",
          }}
          className="flex flex-col justify-between border p-6"
        >
          <div>
            <div className="text-[12px] font-semibold" style={{ color: "var(--brand)" }}>
              {isHe ? "תרומה ישירה (רשות)" : "Direct Contribution (Optional)"}
            </div>
            <h3 className="mt-1 text-[18px] font-semibold" style={{ color: "var(--fg)" }}>
              {isHe ? "תמיכה באמצעות Bit או PayBox" : "Support via Bit or PayBox"}
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              {isHe
                ? "כל סכום — חד-פעמי או מדי פעם — עוזר לממן שרתים ותעודות אבטחה רשמיות ומשאיר את ההגנה נגישה לכל משפחה."
                : "Any amount helps fund always-on servers and official Apple/Windows signing certificates."}
            </p>
          </div>

          <div className="mt-6 space-y-2.5">
            {BIT_URL ? (
              <a
                href={BIT_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-[13.5px] font-semibold hover:opacity-90"
              >
                <span>{isHe ? "תמיכה ב-Bit" : "Support with Bit"}</span>
                <Arrow className="h-4 w-4" />
              </a>
            ) : BIT_PHONE ? (
              <button
                type="button"
                onClick={copyBitPhone}
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-[13.5px] font-semibold hover:opacity-90 cursor-pointer"
              >
                {copiedBit ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>
                  {copiedBit
                    ? isHe
                      ? "מספר ה-Bit הועתק ✓"
                      : "Bit number copied ✓"
                    : isHe
                      ? `העתק מספר Bit: ${BIT_PHONE}`
                      : `Copy Bit Number: ${BIT_PHONE}`}
                </span>
              </button>
            ) : (
              <div
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border)",
                  color: "var(--fg-muted)",
                }}
                className="rounded-xl border px-4 py-3 text-center text-[13px]"
              >
                {isHe
                  ? "קישור ומספר Bit / PayBox יתעדכנו כאן בקרוב."
                  : "Direct Bit / PayBox details will be published here shortly."}
              </div>
            )}

            {PAYBOX_URL && (
              <a
                href={PAYBOX_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="inline-flex w-full items-center justify-center gap-2 border px-5 py-2.5 text-[13px] font-medium hover:bg-[var(--bg-subtle)]"
              >
                <span>{isHe ? "תמיכה ב-PayBox" : "Support with PayBox"}</span>
                <Arrow className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Open-Source Contribution Card */}
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border)",
            borderRadius: "var(--radius-card)",
          }}
          className="flex flex-col justify-between border p-6"
        >
          <div>
            <div className="text-[12px] font-semibold" style={{ color: "var(--brand)" }}>
              {isHe ? "קהילת הקוד הפתוח" : "Open-Source Community"}
            </div>
            <h3 className="mt-1 text-[18px] font-semibold" style={{ color: "var(--fg)" }}>
              {isHe ? "תרומת קוד, בדיקות ודיווח אתרים" : "Contribute Code, Audits & Blocklists"}
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              {isHe
                ? "מפתחים, אנשי אבטחה או משתמשים שרוצים לדווח על אתר חסום בטעות או להוסיף שיפורים — מאגר הקוד פתוח לכולם ב-GitHub."
                : "Developers, security researchers, and community members can submit Pull Requests, audit our code, or report false positives on GitHub."}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-2.5">
            <a
              href="https://github.com/Shomer-Plus/shomer"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--fg)",
                borderRadius: "var(--radius-btn)",
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 border px-5 py-3 text-[13.5px] font-semibold hover:bg-[var(--bg-subtle)]"
            >
              <Code2 className="h-4 w-4" style={{ color: "var(--brand)" }} />
              <span>{isHe ? "עבור למאגר ב-GitHub" : "Open GitHub Repo"}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Subtle Bottom Back Link */}
      <div className="mt-10 text-center">
        <Link
          href="/dashboard"
          style={{ color: "var(--fg-dim)" }}
          className="text-[13px] underline-offset-4 hover:text-[var(--fg)] hover:underline"
        >
          {isHe ? "חזרה ללוח הבקרה של שומר+" : "Back to Shomer+ Dashboard"}
        </Link>
      </div>
    </div>
  );
}
