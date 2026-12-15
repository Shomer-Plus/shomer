"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Send, ShieldAlert } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

export function BlockedClient() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";
  const searchParams = useSearchParams();

  const domain = searchParams.get("domain")?.trim() || "";
  const category = searchParams.get("category")?.trim() || "";

  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div
      dir={dir}
      className="mx-auto flex min-h-[calc(100vh-140px)] max-w-[540px] flex-col items-center justify-center px-5 py-14"
    >
      <div
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
          borderRadius: "var(--radius-card)",
        }}
        className="w-full border p-7 text-center sm:p-9"
      >
        <div
          className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: "var(--brand-soft)",
            color: "var(--brand)",
          }}
        >
          <ShieldAlert className="h-7 w-7" />
        </div>

        <h1
          style={{ color: "var(--fg)", letterSpacing: "-0.025em" }}
          className="text-2xl font-semibold"
        >
          {isHe ? "הגישה לאתר זה נחסמה על ידי שומר+" : "Access Blocked by Shomer+"}
        </h1>

        {domain && (
          <div
            dir="ltr"
            style={{
              backgroundColor: "var(--bg-subtle)",
              color: "var(--fg)",
              borderColor: "var(--border)",
            }}
            className="mx-auto mt-3 inline-block rounded-full border px-4 py-1 font-mono text-[13px]"
          >
            {domain}
          </div>
        )}

        <p
          style={{ color: "var(--fg-muted)" }}
          className="mt-3 text-[14px] leading-relaxed"
        >
          {category
            ? isHe
              ? `האתר מסווג תחת הקטגוריה "${category}" בהתאם לפרופיל ההגנה הפעיל על המכשיר.`
              : `This site is categorized under "${category}" based on your active device protection profile.`
            : isHe
              ? "האתר נחסם בהתאם לפרופיל ההגנה הפעיל על המכשיר כדי לשמור על גלישה נקייה ובטוחה."
              : "This website was blocked by your active on-device protection profile."}
        </p>

        <div
          style={{ borderTop: "1px solid var(--border)" }}
          className="mt-6 pt-6 text-start"
        >
          {submitted ? (
            <div
              className="flex flex-col items-center gap-2 rounded-xl border p-5 text-center"
              style={{
                backgroundColor: "var(--brand-soft)",
                borderColor: "rgba(16, 185, 129, 0.25)",
              }}
            >
              <CheckCircle2 className="h-6 w-6" style={{ color: "var(--brand)" }} />
              <div className="text-[14.5px] font-semibold" style={{ color: "var(--fg)" }}>
                {isHe ? "בקשת הפתיחה נשמרה ונשלחה לאישור" : "Unblock Request Sent"}
              </div>
              <p className="text-[12.5px]" style={{ color: "var(--fg-muted)" }}>
                {isHe
                  ? "מנהל החשבון או החנות יכולים לאשר אותה בלחיצה אחת בלשונית 'בקשות אישור' בדשבורד."
                  : "Your account guardian or shop admin can approve it in one click under Requests in the Dashboard."}
              </p>
            </div>
          ) : (
            <form onSubmit={handleRequestSubmit} className="space-y-3">
              <label
                className="block text-[13px] font-semibold"
                style={{ color: "var(--fg)" }}
              >
                {isHe ? "צריך את האתר הזה לצורך עבודה או לימודים?" : "Need this site for work or study?"}
              </label>
              <input
                required
                dir={dir}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isHe
                    ? "הסבר קצר למנהל החשבון (למשל: אתר ספק לעבודה)..."
                    : "Brief reason for your guardian (e.g. work vendor portal)..."
                }
                className="shomer-input w-full px-4 py-2.5 text-start text-[13.5px]"
              />
              <button
                type="submit"
                style={{
                  backgroundColor: "var(--inv-bg)",
                  color: "var(--inv-fg)",
                  borderRadius: "var(--radius-btn)",
                }}
                className="inline-flex w-full items-center justify-center gap-2 py-2.5 text-[13.5px] font-semibold hover:opacity-90 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isHe ? "שלח בקשת פתיחה לאישור" : "Request Site Unblock"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
