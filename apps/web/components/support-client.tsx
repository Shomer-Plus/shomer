"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Copy,
  GitPullRequest,
  Heart,
  LifeBuoy,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { ShomerLogo } from "@/components/shomer-logo";

const BIT_PHONE = process.env.NEXT_PUBLIC_BIT_PHONE ?? "";
const BIT_URL = process.env.NEXT_PUBLIC_BIT_URL ?? "";
const PAYBOX_URL = process.env.NEXT_PUBLIC_PAYBOX_URL ?? "";

const SUGGESTED_AMOUNTS = [18, 36, 72, 180] as const;

export function SupportClient() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";
  const Arrow = isHe ? ArrowLeft : ArrowRight;

  const [tab, setTab] = useState<"donate" | "opensource">("donate");
  const [selectedAmount, setSelectedAmount] = useState<number>(36);
  const [copiedBit, setCopiedBit] = useState(false);

  const copyBitPhone = async () => {
    if (!BIT_PHONE) return;
    try {
      await navigator.clipboard.writeText(BIT_PHONE);
      setCopiedBit(true);
      window.setTimeout(() => setCopiedBit(false), 2000);
    } catch {}
  };

  const transparencyPoints = isHe
    ? [
        {
          title: "שרתים זמינים 24/7 ללא המתנה",
          desc: "תשתית ענן ומסד נתונים מהיר כדי שהדשבורד ופורטל החנויות ייפתחו תמיד בשנייה אחת.",
        },
        {
          title: "תעודות חתימה רשמיות ל-Apple ו-Windows",
          desc: "מימון תעודת Apple Developer להפעלת MDM באייפון ותעודת חתימה רשמית ל-Windows.",
        },
        {
          title: "תחזוקת רשימות סינון ואתרי חובה ישראליים",
          desc: "עדכון שוטף כדי שכל בנק, קופת חולים או שירות חיוני יעבוד חלק והסינון יישאר הרמטי.",
        },
      ]
    : [
        {
          title: "Always-On 24/7 Cloud Infrastructure",
          desc: "Fast dedicated servers and Postgres hosting so your dashboard and shop portal load instantly.",
        },
        {
          title: "Official Apple & Windows Signing Certificates",
          desc: "Funds Apple Developer APNs for Supervised iPhone MDM and Windows code-signing.",
        },
        {
          title: "Continuous Blocklist & OS Maintenance",
          desc: "Ongoing updates to blocklists, essential allowlists, and new Android/iOS compatibility.",
        },
      ];

  return (
    <div dir={dir} className="grid min-h-[calc(100vh-64px)] lg:grid-cols-2">
      {/* Editorial Mission Side — matches flagship AuthGate & Landing Hero DNA */}
      <div
        className="relative flex flex-col justify-between overflow-hidden border-b px-6 py-14 sm:px-14 lg:border-b-0 lg:border-e lg:px-20 lg:py-20"
        style={{
          background:
            "radial-gradient(ellipse 75% 55% at 50% 0%, rgba(16, 185, 129, 0.13) 0%, rgba(163, 230, 53, 0.04) 45%, transparent 75%)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto w-full max-w-[480px] lg:mx-0">
          <div className="inline-flex items-center gap-2.5 text-[13px] font-medium" style={{ color: "var(--brand)" }}>
            <Heart className="h-4 w-4" />
            <span>{isHe ? "100% חינם וקוד פתוח לזיכוי הרבים" : "100% Free & Open Source"}</span>
          </div>

          <h1
            style={{ color: "var(--fg)", letterSpacing: "-0.03em" }}
            className="mt-6 text-3xl font-semibold leading-[1.15] sm:text-[42px]"
          >
            {isHe ? (
              <>
                אינטרנט נקי לכולם.
                <br />
                <span style={{ color: "var(--fg-muted)" }}>בלי מנוי ובלי תנאים.</span>
              </>
            ) : (
              <>
                Clean internet for all.
                <br />
                <span style={{ color: "var(--fg-muted)" }}>Free forever, zero strings.</span>
              </>
            )}
          </h1>

          <p
            style={{ color: "var(--fg-muted)" }}
            className="mt-5 text-[15px] leading-relaxed"
          >
            {isHe
              ? "שומר+ נבנה כדי שכל משפחה, הורה ובעל עסק יוכלו להגן על עצמם ועל הילדים בלי לשלם אלפי שקלים. תמיכה היא רשות מלאה בלבד — ועוזרת לנו להחזיק את התשתית חזקה ופתוחה."
              : "Shomer+ was built so every family and business can stay protected without expensive lock-in. Contributions are completely optional and directly sustain the open-source infrastructure."}
          </p>

          {/* Clean Hairline-Divided Transparency List — Zero Boxy Clutter */}
          <div className="mt-10 divide-y" style={{ borderColor: "var(--border)" }}>
            {transparencyPoints.map((pt) => (
              <div
                key={pt.title}
                className="flex items-start gap-3.5 py-4 first:pt-0 last:pb-0"
                style={{ borderColor: "var(--border)" }}
              >
                <span
                  className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand)" }}
                >
                  <Check className="h-3 w-3 stroke-[2.5]" />
                </span>
                <div>
                  <div className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
                    {pt.title}
                  </div>
                  <p className="mt-0.5 text-[13px] leading-relaxed" style={{ color: "var(--fg-dim)" }}>
                    {pt.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Always-Accessible Anti-Lockout Guarantee Footer */}
        <div
          className="mx-auto mt-12 flex w-full max-w-[480px] items-start gap-2.5 pt-6 text-[12.5px] leading-relaxed lg:mx-0"
          style={{ borderTop: "1px solid var(--border)", color: "var(--fg-dim)" }}
        >
          <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
          <span>
            {isHe
              ? "הבטחת Anti-Lockout: אתר שומר+ תמיד נשאר פתוח ונגיש בכל רמת סינון — כדי שתמיד תהיה לך גישה לניהול, איפוס חירום או הסרה."
              : "Anti-Lockout Guarantee: Shomer+ always stays reachable at every protection level for emergency reset, recovery, or removal."}
          </span>
        </div>
      </div>

      {/* Clean, Airy Action Side — Identical Calm Precision to AuthGate */}
      <div className="flex flex-col justify-center px-6 py-14 sm:px-14 lg:px-20">
        <div className="mx-auto w-full max-w-[430px]">
          <div className="mb-7 flex items-center gap-3">
            <ShomerLogo className="h-8 w-8" />
            <span style={{ color: "var(--fg-muted)" }} className="text-[13px] font-medium">
              {isHe ? "תמיכה בפרויקט שומר+" : "Support Shomer+"}
            </span>
          </div>

          <h2
            style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
            className="text-2xl font-semibold"
          >
            {isHe ? "רוצה לקחת חלק ולתמוך?" : "Want to support the mission?"}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
            {isHe
              ? "בחר את הדרך הנוחה לך — תרומה ישירה לתשתית או תרומה לקוד הפתוח."
              : "Choose what works best for you — a voluntary contribution or open-source collaboration."}
          </p>

          {/* Segmented Switcher */}
          <div
            className="mt-7 grid grid-cols-2 gap-1 rounded-xl p-1"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setTab("donate")}
              className="rounded-lg py-2 text-[13px] font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: tab === "donate" ? "var(--bg-elev)" : "transparent",
                color: tab === "donate" ? "var(--fg)" : "var(--fg-muted)",
                boxShadow: tab === "donate" ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
              }}
            >
              {isHe ? "תמיכה ב-Bit / PayBox" : "Direct Support"}
            </button>
            <button
              type="button"
              onClick={() => setTab("opensource")}
              className="rounded-lg py-2 text-[13px] font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: tab === "opensource" ? "var(--bg-elev)" : "transparent",
                color: tab === "opensource" ? "var(--fg)" : "var(--fg-muted)",
                boxShadow: tab === "opensource" ? "0 1px 3px rgba(0,0,0,0.14)" : "none",
              }}
            >
              {isHe ? "קוד פתוח (GitHub)" : "Open Source"}
            </button>
          </div>

          {tab === "donate" ? (
            <div className="mt-6 space-y-5">
              {/* Clean Suggested Amounts */}
              <div className="space-y-2">
                <span className="block text-[12.5px] font-medium" style={{ color: "var(--fg-dim)" }}>
                  {isHe ? "סכום מומלץ (חד-פעמי, רשות לגמרי):" : "Suggested one-time amount (optional):"}
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {SUGGESTED_AMOUNTS.map((amt) => {
                    const active = selectedAmount === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setSelectedAmount(amt)}
                        style={{
                          backgroundColor: active ? "var(--brand-soft)" : "var(--bg-card)",
                          borderColor: active ? "var(--brand)" : "var(--border)",
                          color: active ? "var(--fg)" : "var(--fg-muted)",
                          borderRadius: "var(--radius-control)",
                        }}
                        className="border py-2.5 text-[14px] font-semibold transition-all cursor-pointer"
                      >
                        ₪{amt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Direct Action Buttons */}
              <div className="space-y-2.5 pt-1">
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
                    className="inline-flex w-full items-center justify-center gap-2 py-3.5 text-[14px] font-semibold transition-opacity hover:opacity-90"
                  >
                    <span>
                      {isHe ? `תמיכה של ₪${selectedAmount} ב-Bit` : `Support ₪${selectedAmount} via Bit`}
                    </span>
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
                    className="inline-flex w-full items-center justify-center gap-2 py-3.5 text-[14px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                  >
                    {copiedBit ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>
                      {copiedBit
                        ? isHe
                          ? "מספר ה-Bit הועתק ✓"
                          : "Bit number copied ✓"
                        : isHe
                          ? `העתק מספר Bit (${BIT_PHONE})`
                          : `Copy Bit Number (${BIT_PHONE})`}
                    </span>
                  </button>
                ) : (
                  <div
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border)",
                      borderRadius: "var(--radius-control)",
                    }}
                    className="border p-4 text-center"
                  >
                    <div className="text-[13.5px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? "פרטי ה-Bit וה-PayBox יעודכנו כאן בקרוב" : "Direct Bit & PayBox details coming soon"}
                    </div>
                    <p className="mt-1 text-[12.5px]" style={{ color: "var(--fg-dim)" }}>
                      {isHe
                        ? "בינתיים אפשר לתמוך בכוכב ב-GitHub או לשתף את שומר+ עם משפחות שצריכות הגנה."
                        : "Meanwhile, starring the repo or sharing Shomer+ with families helps tremendously."}
                    </p>
                  </div>
                )}

                {PAYBOX_URL && (
                  <a
                    href={PAYBOX_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--fg)",
                      borderRadius: "var(--radius-btn)",
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 border py-3 text-[13.5px] font-medium hover:bg-[var(--bg-subtle)]"
                  >
                    <span>{isHe ? "תמיכה דרך PayBox" : "Support via PayBox"}</span>
                    <Arrow className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div
                className="flex items-center gap-2 pt-2 text-[12px]"
                style={{ color: "var(--fg-dim)" }}
              >
                <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--brand)" }} />
                <span>
                  {isHe
                    ? "100% רשות — כל היכולות של שומר+ פתוחות בחינם גם ללא תרומה."
                    : "100% optional — every Shomer+ feature remains free regardless of contribution."}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              <a
                href="https://github.com/Shomer-Plus/shomer"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-control)",
                }}
                className="flex items-center justify-between border p-4 transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <Code2 className="h-4.5 w-4.5" style={{ color: "var(--brand)" }} />
                  <div>
                    <div className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? "מאגר הקוד הפתוח ב-GitHub" : "Shomer+ GitHub Repository"}
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--fg-dim)" }}>
                      github.com/Shomer-Plus/shomer
                    </div>
                  </div>
                </div>
                <Arrow className="h-4 w-4" style={{ color: "var(--fg-dim)" }} />
              </a>

              <a
                href="https://github.com/Shomer-Plus/shomer/issues/new"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-control)",
                }}
                className="flex items-center justify-between border p-4 transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-4.5 w-4.5" style={{ color: "var(--brand)" }} />
                  <div>
                    <div className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? "דיווח על אתר או בקשת פיצ'ר" : "Report a Site or Request a Feature"}
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--fg-dim)" }}>
                      {isHe ? "עזרו לנו לשפר את דיוק הסינון לכולם" : "Help improve filtering accuracy"}
                    </div>
                  </div>
                </div>
                <Arrow className="h-4 w-4" style={{ color: "var(--fg-dim)" }} />
              </a>

              <a
                href="https://github.com/Shomer-Plus/shomer/pulls"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-control)",
                }}
                className="flex items-center justify-between border p-4 transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <GitPullRequest className="h-4.5 w-4.5" style={{ color: "var(--brand)" }} />
                  <div>
                    <div className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
                      {isHe ? "הגשת Pull Request" : "Submit a Pull Request"}
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--fg-dim)" }}>
                      {isHe ? "מוגן ב-CI אוטומטי ובסקירת קוד" : "Protected by automated CI & review"}
                    </div>
                  </div>
                </div>
                <Arrow className="h-4 w-4" style={{ color: "var(--fg-dim)" }} />
              </a>
            </div>
          )}

          <div className="mt-8 pt-5 text-center" style={{ borderTop: "1px solid var(--border)" }}>
            <Link
              href="/dashboard"
              style={{ color: "var(--fg-dim)" }}
              className="text-[13px] transition-colors hover:text-[var(--fg)]"
            >
              {isHe ? "חזרה ללוח הבקרה של שומר+" : "Back to Shomer+ Dashboard"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
