"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  MessageSquare,
  Send,
  ShieldAlert,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/context";

export function BlockedClient() {
  const { locale } = useLocale();
  const isHe = locale === "he";
  const dir = isHe ? "rtl" : "ltr";
  const Arrow = isHe ? ArrowLeft : ArrowRight;
  const searchParams = useSearchParams();

  const domain = searchParams.get("domain")?.trim() || "";
  const category = searchParams.get("category")?.trim() || "";

  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  const quickReasons = isHe
    ? ["לצורך עבודה", "לימודים", "בנק או שירות חיוני"]
    : ["For work", "For study", "Banking / essential"];

  const requestMessage = useMemo(() => {
    const cleanReason = reason.trim();
    if (isHe) {
      const lines = [
        "שלום, אשמח לבקש פתיחה לאתר בשומר+:",
        domain ? `אתר: ${domain}` : "אתר: (נחסם במכשיר)",
        ...(category ? [`קטגוריה: ${category}`] : []),
        ...(cleanReason ? [`סיבה: ${cleanReason}`] : []),
        "ניתן לאשר או להוסיף לרשימה המותרת בלוח הבקרה של שומר.",
      ];
      return lines.join("\n");
    }
    const lines = [
      "Hi, could you please approve unblocking this site in Shomer+?",
      domain ? `Site: ${domain}` : "Site: (blocked on device)",
      ...(category ? [`Category: ${category}`] : []),
      ...(cleanReason ? [`Reason: ${cleanReason}`] : []),
      "You can approve it or add it to the allowlist in the Shomer Dashboard.",
    ];
    return lines.join("\n");
  }, [isHe, domain, category, reason]);

  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(requestMessage)}`,
    [requestMessage]
  );

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(requestMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div
      dir={dir}
      className="mx-auto flex min-h-[calc(100vh-140px)] max-w-[540px] flex-col items-center justify-center px-4 py-10 sm:px-5 sm:py-14"
    >
      <div
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border)",
          borderRadius: "var(--radius-card)",
        }}
        className="w-full border p-6 text-center sm:p-9"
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
          className="text-2xl font-semibold leading-tight"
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
            className="mx-auto mt-3 inline-block max-w-full break-all rounded-full border px-4 py-1.5 font-mono text-[13px]"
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
              className="space-y-4 rounded-2xl border p-4 sm:p-5"
              style={{
                backgroundColor: "var(--bg-elev)",
                borderColor: "var(--border-strong)",
              }}
            >
              <div className="flex items-start gap-3">
                <span
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand)",
                  }}
                  className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <CheckCircle2 className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold" style={{ color: "var(--fg)" }}>
                    {isHe ? "הבקשה מוכנה לשליחה לאישור" : "Unblock Request Ready"}
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                    {isHe
                      ? "מטעמי פרטיות הדף הזה אינו שולח היסטוריית גלישה אוטומטית. העתק את ההודעה ושלח בוואטסאפ להורה, לשותף או לחנות — או אשר ישירות בלוח הבקרה."
                      : "For privacy, this page never sends browsing history automatically. Copy and send the message below to your guardian or shop, or approve it directly in the Dashboard."}
                  </p>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border)",
                  borderRadius: "var(--radius-control)",
                  color: "var(--fg)",
                }}
                className="whitespace-pre-wrap break-words border p-3.5 text-[12.5px] leading-relaxed"
              >
                {requestMessage}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleCopyMessage()}
                  className="t3-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 px-4 py-2.5 text-[13px] cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <Copy className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {copied
                      ? isHe
                        ? "ההודעה הועתקה!"
                        : "Message Copied!"
                      : isHe
                        ? "העתק הודעה לוואטסאפ"
                        : "Copy Message"}
                  </span>
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="t3-btn-ghost inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 px-4 py-2.5 text-[13px]"
                >
                  <MessageSquare className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
                  <span>{isHe ? "שלח בוואטסאפ" : "Send via WhatsApp"}</span>
                </a>
              </div>

              <div
                style={{ borderTop: "1px solid var(--border)" }}
                className="flex flex-wrap items-center justify-between gap-2 pt-3"
              >
                <Link
                  href="/dashboard"
                  style={{ color: "var(--brand)" }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[12.5px] font-semibold hover:underline"
                >
                  <span>
                    {isHe
                      ? "הורה או מנהל? פתח את לוח הבקרה לאישור"
                      : "Guardian or admin? Open Dashboard"}
                  </span>
                  <Arrow className="h-3.5 w-3.5 shrink-0" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  style={{ color: "var(--fg-dim)" }}
                  className="min-h-[36px] text-[12px] font-medium hover:underline cursor-pointer"
                >
                  {isHe ? "ערוך סיבה" : "Edit reason"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRequestSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="unblock-reason"
                  className="block text-[13.5px] font-semibold"
                  style={{ color: "var(--fg)" }}
                >
                  {isHe
                    ? "צריך את האתר הזה לצורך עבודה או לימודים?"
                    : "Need this site for work or study?"}
                </label>
                <p className="mt-1 text-[12.5px]" style={{ color: "var(--fg-muted)" }}>
                  {isHe
                    ? "כתוב סיבה קצרה כדי להכין הודעת בקשה מסודרת להורה, לשותף או לחנות."
                    : "Add a short reason to prepare a clean unblock request for your parent, partner, or shop."}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickReasons.map((preset) => {
                  const selected = reason.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      style={{
                        backgroundColor: selected ? "var(--brand-soft)" : "var(--bg-elev)",
                        borderColor: selected ? "var(--brand)" : "var(--border)",
                        color: selected ? "var(--fg)" : "var(--fg-muted)",
                      }}
                      className="min-h-[36px] rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              <input
                id="unblock-reason"
                required
                dir={dir}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  isHe
                    ? "למה צריך לפתוח את האתר? (למשל: עבודה)"
                    : "Reason for unblocking (e.g. work portal)..."
                }
                className="shomer-input min-h-[44px] w-full px-4 py-2.5 text-start text-[13.5px]"
              />

              <button
                type="submit"
                className="t3-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 py-2.5 text-[13.5px] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span>{isHe ? "הכן בקשת פתיחה לאישור" : "Prepare Unblock Request"}</span>
              </button>

              <div className="pt-1 text-center">
                <Link
                  href="/dashboard"
                  style={{ color: "var(--fg-muted)" }}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 text-[12.5px] font-medium transition-colors hover:text-[var(--brand)]"
                >
                  <span>
                    {isHe
                      ? "הורה או מנהל החשבון? כנס ללוח הבקרה לאישור בקשות"
                      : "Parent or guardian? Open Dashboard to approve requests"}
                  </span>
                  <Arrow className="h-3.5 w-3.5 shrink-0" />
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
