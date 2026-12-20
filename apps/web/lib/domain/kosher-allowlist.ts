/**
 * Pure Domain Module: Curated Israeli & Global Kosher Business Essential Allowlist (ADR-0020).
 *
 * Used when `allowlistOnly` (Default-Deny) mode is active on `kosher` devices:
 * EVERYTHING on the internet is blocked by default EXCEPT these essential daily
 * communication, navigation, banking, health, government, and work domains
 * (plus any domains the user explicitly adds to `customAllowlist`).
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export interface KosherAllowlistGroup {
  id: string;
  labelHe: string;
  labelEn: string;
  domains: readonly string[];
}

export const KOSHER_ALLOWLIST_GROUPS: readonly KosherAllowlistGroup[] = [
  {
    id: "messaging",
    labelHe: "וואטסאפ ותקשורת",
    labelEn: "WhatsApp & Messaging",
    domains: [
      "whatsapp.com",
      "whatsapp.net",
      "wa.me",
      "g.whatsapp.net",
      "web.whatsapp.com",
    ],
  },
  {
    id: "navigation_transport",
    labelHe: "ניווט, חניה ותחבורה ציבורית",
    labelEn: "Navigation, Parking & Transit",
    domains: [
      "waze.com",
      "maps.google.com",
      "maps.googleapis.com",
      "moovit.com",
      "moovitapp.com",
      "pango.co.il",
      "cellopark.co.il",
      "rail.co.il",
      "egged.co.il",
      "ravpass.co.il",
      "hopon.co.il",
      "bus.gov.il",
      "gett.com",
    ],
  },
  {
    id: "banking_payments",
    labelHe: "בנקים, ביט ותשלומים",
    labelEn: "Banks, Bit & Payments",
    domains: [
      "bankhapoalim.co.il",
      "leumi.co.il",
      "discountbank.co.il",
      "mizrahi-tefahot.co.il",
      "fibi.co.il",
      "bankjerusalem.co.il",
      "yahav.co.il",
      "onezero.co.il",
      "pepper.co.il",
      "bitpay.co.il",
      "payboxapp.com",
      "cal-online.co.il",
      "max.co.il",
      "isracard.co.il",
      "amex.co.il",
      "poalim.co.il",
    ],
  },
  {
    id: "health_gov",
    labelHe: "קופות חולים, ממשלה ושירותים",
    labelEn: "Health Funds, Gov & Utilities",
    domains: [
      "clalit.co.il",
      "maccabi4u.co.il",
      "meuhedet.co.il",
      "leumit.co.il",
      "mda.org.il",
      "gov.il",
      "my.gov.il",
      "btl.gov.il",
      "israelpost.co.il",
      "iec.co.il",
      "bezeq.co.il",
      "partner.co.il",
      "cellcom.co.il",
      "pelephone.co.il",
      "hot.net.il",
    ],
  },
  {
    id: "work_productivity",
    labelHe: "מייל, עבודה ושירותי מערכת חיוניים",
    labelEn: "Email, Work & Essential OS Services",
    domains: [
      "google.com",
      "google.co.il",
      "mail.google.com",
      "gmail.com",
      "accounts.google.com",
      "drive.google.com",
      "docs.google.com",
      "calendar.google.com",
      "translate.google.com",
      "googleapis.com",
      "connectivitycheck.gstatic.com",
      "clients3.google.com",
      "android.clients.google.com",
      "mtalk.google.com",
      "outlook.com",
      "office.com",
      "microsoftonline.com",
      "zoom.us",
      "github.com",
      "objects.githubusercontent.com",
      "release-assets.githubusercontent.com",
    ],
  },
  {
    id: "torah_study",
    labelHe: "תורה ולימוד",
    labelEn: "Torah & Study",
    domains: [
      "dirshu.co.il",
    ],
  },
] as const;

export const KOSHER_ESSENTIAL_ALLOWLIST: readonly string[] = Array.from(
  new Set(KOSHER_ALLOWLIST_GROUPS.flatMap((g) => g.domains))
);
