/**
 * Pure Domain Module: Israeli Essentials Allowlist.
 *
 * Guarantees that critical Israeli banking, healthcare, transit, payment, and
 * government services are never accidentally blocked by any protection profile.
 *
 * Enforced by ESLint (ADR-0007): zero database, Next.js, or React imports.
 */

export interface IsraeliEssentialCategory {
  id: "banking" | "payments" | "healthcare" | "government" | "navigation_transit";
  labelHe: string;
  labelEn: string;
  domains: readonly string[];
}

export const ISRAELI_ESSENTIAL_CATEGORIES: readonly IsraeliEssentialCategory[] = [
  {
    id: "banking",
    labelHe: "בנקים ישראליים",
    labelEn: "Israeli Banks",
    domains: [
      "leumi.co.il",
      "bankhapoalim.co.il",
      "discountbank.co.il",
      "mizrahi-tefahot.co.il",
      "fibi.co.il",
      "onezerobank.com",
      "yahav.co.il",
      "mercantile.co.il",
    ],
  },
  {
    id: "payments",
    labelHe: "תשלומים וכרטיסי אשראי",
    labelEn: "Payments & Credit Cards",
    domains: [
      "bitpay.co.il",
      "payboxapp.com",
      "max.co.il",
      "isracard.co.il",
      "cal-online.co.il",
    ],
  },
  {
    id: "healthcare",
    labelHe: "קופות חולים ובריאות",
    labelEn: "Healthcare (Kupot Holim)",
    domains: [
      "clalit.co.il",
      "maccabi4u.co.il",
      "meuhedet.co.il",
      "leumit.co.il",
      "mda.org.il",
    ],
  },
  {
    id: "government",
    labelHe: "שירותי ממשלה ודואר",
    labelEn: "Government & Postal Services",
    domains: [
      "gov.il",
      "my.gov.il",
      "btl.gov.il",
      "israelpost.co.il",
    ],
  },
  {
    id: "navigation_transit",
    labelHe: "ניווט, חניה ותחבורה ציבורית",
    labelEn: "Navigation, Parking & Transit",
    domains: [
      "waze.com",
      "pango.co.il",
      "cello.co.il",
      "ravkavonline.co.il",
      "rail.co.il",
      "moovitapp.com",
    ],
  },
] as const;

export const ALL_ISRAELI_ESSENTIAL_DOMAINS: readonly string[] =
  ISRAELI_ESSENTIAL_CATEGORIES.flatMap((c) => c.domains);

export function isIsraeliEssentialDomain(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!normalized) return false;
  return ALL_ISRAELI_ESSENTIAL_DOMAINS.some(
    (d) => normalized === d || normalized.endsWith(`.${d}`)
  );
}
