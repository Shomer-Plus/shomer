import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ComparisonSection } from "@/components/comparison-section";
import { DomainLookupWidget } from "@/components/compare/domain-lookup-widget";
import { PricingTransparency } from "@/components/pricing-transparency";
import {
  buildAlternates,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  serializeJsonLd,
} from "@/lib/domain/seo";

export const metadata: Metadata = {
  title: "השוואת סינון אינטרנט 2026: שומר+ מול אינטרנט רימון, נטפרי והדרן",
  description:
    "השוואה שקופה ומלאה בין שומר+ (חינם וקוד פתוח, ₪0 לתמיד) לבין אינטרנט רימון, נטפרי והדרן: מחיר, פרטיות, מהירות, חסימת ערוצי וואטסאפ, אנדרואיד, ווינדוס ואייפון. Free open-source alternative to Internet Rimon and NetFree.",
  alternates: buildAlternates("/compare"),
  openGraph: {
    title: "שומר+ מול אינטרנט רימון, נטפרי והדרן — השוואת סינון אינטרנט חינם",
    description:
      "למה לשלם ₪35–₪70 בחודש על סינון אינטרנט? השוואה מלאה של שומר+ (100% חינם, קוד פתוח ומקומי על המכשיר) מול ספקיות הסינון בתשלום.",
    url: "/compare",
    type: "article",
    locale: "he_IL",
    alternateLocale: ["en_US"],
  },
};

const COMPARE_FAQ = [
  {
    question: "האם שומר+ באמת חינמי לחלוטין ללא הגבלת זמן?",
    answer:
      "כן. שומר+ הוא פרויקט קוד פתוח (MIT) ב-GitHub — ₪0 לתמיד, ללא מנוי חודשי, ללא תקופת ניסיון וללא מכירת מידע.",
  },
  {
    question: "האם שומר+ עובד בכל ספק אינטרנט וסלולר בישראל?",
    answer:
      "כן. בניגוד לספקי סינון שמחייבים מעבר ספק (ISP), שומר+ פועל מקומית על המכשיר ולכן עובד על כל רשת Wi-Fi או סלולר (פרטנר, סלקום, פלאפון, בזק, הוט ועוד).",
  },
  {
    question: "האם שומר+ חוסם אפליקציות מותקנות כמו YouTube, TikTok ו-Play Store באנדרואיד?",
    answer:
      "כן. אפליקציית האנדרואיד של שומר+ כוללת חסימת אפליקציות וחנויות אפליקציות (Play Store, GetApps, Galaxy Store, YouTube, TikTok), חסימת ערוצי וואטסאפ, וחסימת תמונות גוגל ומצב AI.",
  },
  {
    question: "Is Shomer+ a free open-source alternative to Internet Rimon and NetFree?",
    answer:
      "Yes. Shomer+ is 100% free ($0 forever) and open source, providing on-device DNS & local proxy filtering, WhatsApp Channels Guard, app blocking, and SafeSearch across Android, Windows, iOS, macOS, and Linux.",
  },
] as const;

export default function ComparePage() {
  const breadcrumbJsonLd = serializeJsonLd(
    buildBreadcrumbJsonLd([
      { name: "דף הבית", path: "/" },
      { name: "השוואת סינון אינטרנט", path: "/compare" },
    ])
  );
  const faqJsonLd = serializeJsonLd(buildFaqPageJsonLd(COMPARE_FAQ));

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />
      <Navbar />
      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-6 pt-16 pb-6 text-center">
          <p className="text-xs font-semibold tracking-wider uppercase text-[var(--brand)]">
            השוואה שקופה · 100% קוד פתוח וחינם
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">
            שומר+ מול אינטרנט רימון, נטפרי והדרן
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-[var(--fg-muted)] sm:text-lg">
            כל מה שצריך לדעת לפני שבוחרים סינון אינטרנט למשפחה, לילדים או לטלפון עסקי כשר —
            בלי דמי מנוי חודשיים, בלי להעביר את היסטוריית הגלישה בענן ובשליטה מלאה מהדשבורד.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/dashboard"
              className="t3-btn-primary inline-flex items-center px-6 py-3 text-sm font-semibold"
            >
              התחל בחינם (או נסה חשבון הדגמה)
            </Link>
            <Link
              href="/guide"
              className="t3-btn-ghost inline-flex items-center px-6 py-3 text-sm font-semibold"
            >
              מדריך התקנה ושאלות נפוצות
            </Link>
          </div>
        </section>

        <DomainLookupWidget />
        <ComparisonSection />
        <PricingTransparency />
      </main>
      <Footer />
    </div>
  );
}
