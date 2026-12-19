import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { GuideClient, type GuideFaqItem } from "@/components/guide-client";
import { HonestProtectionMatrix } from "@/components/guide/honest-protection-matrix";

const GUIDE_FAQ_ITEMS: readonly GuideFaqItem[] = [
  {
    id: "vs-rimon-netfree-hadran",
    categoryHe: "השוואה ושקיפות",
    categoryEn: "Comparison",
    questionHe: "איך שומר+ שונה מאינטרנט רימון, נטפרי או הדרן?",
    questionEn:
      "How is Shomer+ different from Internet Rimon, NetFree, or Hadran?",
    answerHe:
      "שומר+ הוא 100% חינם (₪0 לתמיד, בלי מנוי של ₪35–₪70 בחודש), קוד פתוח ושקוף לחלוטין ב-GitHub, ופועל 100% מקומית על המכשיר שלכם. בניגוד לספקיות בתשלום שמנתבות את כל תעבורת האינטרנט שלכם דרך שרתי צד שלישי או מתקינות תעודות ריגול שמאטות את הגלישה — שומר+ לא אוסף ולא שומר היסטוריית גלישה בענן, עובד בכל ספק אינטרנט וסלולר, ושומר על מהירות גלישה מלאה.",
    answerEn:
      "Shomer+ is 100% free ($0 forever, with no monthly subscription), fully open source on GitHub, and runs 100% locally on your own device. Unlike paid providers that route all your traffic through remote proxy/MITM servers, Shomer+ collects zero cloud browsing logs, works on any ISP or cellular carrier, and keeps full browsing speed.",
  },
  {
    id: "whatsapp-channels-android",
    categoryHe: "אנדרואיד ווואטסאפ",
    categoryEn: "Android & WhatsApp",
    questionHe:
      "איך חוסמים ערוצי וואטסאפ באנדרואיד בלי לפגוע בשיחות ובקבוצות עבודה?",
    questionEn:
      "How do I block WhatsApp Channels on Android without breaking calls or work groups?",
    answerHe:
      "אפליקציית שומר+ לאנדרואיד כוללת מנגנון ייעודי לחסימת ערוצי וואטסאפ (WhatsApp Channel Guard) הפועל מקומית על המכשיר ומחוזק במצב Device Owner. הוא חוסם את לשונית העדכונים, החיפוש והצפייה בערוצים ציבוריים — בזמן ששיחות פרטיות, קבוצות משפחה ועבודה, שיחות קול ווידאו ושליחת קבצים ממשיכים לעבוד 100% חלק וללא הפרעה.",
    answerEn:
      "Shomer+ for Android includes an on-device WhatsApp Channel Guard hardened with Android Device Owner. It blocks the public Channels discovery feed and channel browsing while keeping 1-on-1 chats, family and work groups, voice/video calls, and file sharing 100% intact.",
  },
  {
    id: "kosher-business-phone",
    categoryHe: "טלפון עסקי כשר",
    categoryEn: "Kosher Business",
    questionHe:
      "איך מגדירים טלפון עסקי כשר עם בנקים, ביט, ווייז וגוגל ללא תמונות?",
    questionEn:
      "How do I set up a Kosher Business phone with banks, Bit, Waze, and Google without images?",
    answerHe:
      "בדשבורד של שומר+ בוחרים בלחיצה אחת את פרופיל ״עסקי כשר״ (Kosher Business). הפרופיל כולל רשימת אישור מובנית לשירותים חיוניים בישראל ובעולם — כל הבנקים, ביט, פייבוקס, ווייז, Gov.il, קופות חולים, ג׳ימייל ווואטסאפ לעבודה — תוך חסימת רשתות חברתיות, אתרי וידאו ותוכן לא ראוי, ואפשרות לחסימת שרתי תמונות (Image CDNs) מקומית לחוויית עבודה נקייה וממוקדת.",
    answerEn:
      "In the Shomer+ Dashboard, pick the built-in Kosher Business preset in one click. It pre-allows essential services — banks, Bit, PayBox, Waze, Gov.il, HMOs, Gmail, and WhatsApp chats — while blocking social feeds, video portals, and inappropriate content, with an optional local image-CDN block for clean, distraction-free search and work.",
  },
  {
    id: "local-image-filtering-transparency",
    categoryHe: "פרטיות וסינון תמונות",
    categoryEn: "Privacy & Images",
    questionHe:
      "האם יש סינון תמונות ב-AI בענן או שאפשר לחסום את כל התמונות מקומית?",
    questionEn:
      "Does Shomer+ do cloud AI image scanning, or can I block all images locally?",
    answerHe:
      "בשקיפות מלאה וביושר: שומר+ לא שולח את התמונות או את תעבורת הרשת שלכם לשרתי AI בענן — כי סינון תמונות בענן מחייב פתיחת הצפנת HTTPS בתעודת MITM, מאט את הגלישה ועולה מנוי חודשי. במקום זאת, הכל קורה מקומית אצלכם: אכיפת SafeSearch במנועי חיפוש, חסימת דומיינים ושרתי מדיה בעייתיים, ואפשרות להפעיל מצב חסימת תמונות מקומי מלא לגלישה טקסטואלית נקייה.",
    answerEn:
      "In full transparency: Shomer+ does NOT send your web traffic or images to cloud AI scanning servers, because cloud image inspection requires breaking HTTPS via a root MITM certificate, adds latency, and requires monthly fees. Instead, everything runs locally on your device: strict SafeSearch enforcement, domain/CDN media blocking, and an optional strict local image-blocking mode for clean text-focused browsing.",
  },
  {
    id: "anti-lockout-emergency-reset",
    categoryHe: "בטיחות רשת וחירום",
    categoryEn: "Anti-Lockout Safety",
    questionHe: "מה קורה אם האינטרנט נתקע או שצריך להסיר בחירום?",
    questionEn:
      "What happens if the internet gets stuck or I need an emergency reset?",
    answerHe:
      "שומר+ בנוי סביב הבטחת Anti-Lockout מחמירה: ב-Windows המנוע בודק שפורט 53 עובד ומחזיר תשובת DNS תקינה לפני כל נעילת רשת (Bind-Before-Lock), ומשחזר הגדרות DHCP וחומת אש אוטומטית בכיבוי, יציאה או הסרה. בנוסף, אתר שומר+ נשאר נגיש תמיד גם בסינון מחמיר, ותמיד זמין לכם כפתור איפוס חירום בממשק, במגש המערכת, בתפריט ההתחלה (--emergency-reset) ודרך הסקריפט העצמאי Reset-ShomerNetwork.ps1.",
    answerEn:
      "Shomer+ is engineered around a strict Anti-Lockout Contract: on Windows, the local DNS engine verifies port 53 responds to a live self-query before locking any OS DNS or firewall rules (Bind-Before-Lock), and automatically restores DHCP DNS and firewall rules on disable, exit, or uninstall. The Shomer+ website stays permanently reachable, and a 1-click Emergency Network Reset is always available in the UI, system tray, Start Menu (--emergency-reset), and the standalone Reset-ShomerNetwork.ps1 script.",
  },
  {
    id: "b2b-shop-technician-5-min",
    categoryHe: "חנויות סלולר וטכנאים (B2B)",
    categoryEn: "B2B Shops & Techs",
    questionHe:
      "איך בעל חנות סלולר או טכנאי קהילתי יכול להתקין ללקוחות ב-5 דקות?",
    questionEn:
      "How can a mobile phone shop or community technician install Shomer+ for customers in 5 minutes?",
    answerHe:
      "דרך פורטל המשווקים החינמי (/reseller): בוחרים פרופיל מותאם ללקוח (עסקי כשר, נוער או משפחה), מציגים את קוד ה-QR של Android Enterprise Device Owner או מפיקים פרופיל .mobileconfig מוצפן (DoH) ל-iOS, והמכשיר מוכן תוך 5 דקות. השימוש בתוכנה עולה לחנות ₪0 — כך שבעלי חנויות וטכנאים שומרים לעצמם 100% משכר העבודה והשירות.",
    answerEn:
      "Through our free Reseller Portal (/reseller): select a customer preset (Kosher Business, Youth, or Family), scan the generated Android Enterprise Device Owner QR code or install the encrypted DoH .mobileconfig iOS profile, and hand over a configured phone in 5 minutes. Software licensing is $0, so shops and technicians keep 100% of their service fee.",
  },
];

function buildFaqJsonLd(items: readonly GuideFaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.questionHe,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answerHe,
      },
    })),
  };
}

export const metadata: Metadata = {
  title: "מדריך התקנה ושאלות נפוצות | Setup Guide & FAQ",
  description:
    "המדריך המלא להתקנת שומר+ ב-3 דקות באנדרואיד, אייפון, Windows וחנויות סלולר — תשובות על חסימת ערוצי וואטסאפ, טלפון עסקי כשר, סינון מקומי והבטחת Anti-Lockout. Complete 3-minute setup guide and FAQ for Shomer+.",
  alternates: {
    canonical: "/guide",
  },
  openGraph: {
    title: "מדריך התקנה ושאלות נפוצות | שומר+ (Shomer+)",
    description:
      "התקנה ב-3 דקות לאנדרואיד, אייפון, Windows וחנויות B2B + תשובות שקופות על סינון מקומי בחינם (₪0).",
    url: "/guide",
    type: "article",
  },
  twitter: {
    card: "summary_large_image",
    title: "מדריך התקנה ושאלות נפוצות | שומר+ (Shomer+)",
    description:
      "התקנה ב-3 דקות לאנדרואיד, אייפון, Windows וחנויות B2B + תשובות שקופות על סינון מקומי בחינם (₪0).",
  },
};

export default function GuidePage() {
  const faqJsonLd = buildFaqJsonLd(GUIDE_FAQ_ITEMS);

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <Navbar />
      <main className="flex-1">
        <GuideClient faqItems={GUIDE_FAQ_ITEMS} />
        <HonestProtectionMatrix />
      </main>
      <Footer />
    </div>
  );
}
