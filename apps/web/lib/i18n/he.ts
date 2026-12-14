export const he = {
  dir: "rtl" as "rtl" | "ltr",
  lang: "he" as "he" | "en",
  brand: {
    name: "שומר",
    englishName: "Shomer",
    tagline: "הגנה נקייה על המכשיר. חינם לתמיד.",
  },
  nav: {
    howItWorks: "איך זה עובד",
    simulator: "רמות הגנה",
    lockMode: "מנגנון נעילה",
    download: "הורדה",
    openSource: "קוד פתוח",
    switchLang: "English",
    cta: "הורדה חינם",
  },
  hero: {
    badge: "100% חינמי • קוד פתוח • פועל מקומית על המכשיר",
    titleStart: "אינטרנט נקי ובטוח לכל המשפחה —",
    titleHighlight: "בלי תשלום חודשי ובלי ענן.",
    subtitle:
      "בינארי קליל ומודרני שפועל ישירות על המחשב והטלפון שלך. חוסם תוכן לא הולם, אוכף SafeSearch, מונע עקיפות — ושומר על הפרטיות שלך ב-100% אצלך במכשיר.",
    primaryCta: "הורדה עבור",
    secondaryCta: "נסה את רמות ההגנה",
    stats: [
      { value: "0 ₪", label: "חינם לתמיד, תרומה לקהילה" },
      { value: "< 18MB", label: "צריכת זיכרון קלילה במיוחד" },
      { value: "0 שרתים", label: "התעבורה לא עוברת בענן שלנו" },
    ],
  },
  howItWorks: {
    eyebrow: "ארכיטקטורה מקומית (On-Device)",
    title: "איך שומר מסנן תוכן בלי להאט את האינטרנט?",
    subtitle:
      "במקום לנתב את כל הגלישה שלך דרך שרת מרוחק ויקר, שומר מריץ מסנן DNS מקומי ב-Rust ישירות על המכשיר — עם 4 שכבות נגד עקיפה.",
    legendAllowed: "אתר בטוח — עובר ישירות (פחות מ-1ms)",
    legendBlocked: "תוכן חסום — נבלם מקומית על המכשיר",
    legendZeroCloud: "אפס מעקב • אפס שרתים חיצוניים",
    layers: [
      {
        title: "מסנן DNS מקומי מהיר",
        desc: "בנוי ב-Rust על מאגרי OISD NSFW, HaGeZi ו-UT1. חוסם מאות אלפי דומיינים בשבריר מילי-שנייה.",
      },
      {
        title: "אכיפת SafeSearch אוטומטית",
        desc: "כופה חיפוש בטוח ב-Google, YouTube, Bing ו-DuckDuckGo בלי צורך בפענוח SSL פולשני.",
      },
      {
        title: "חסימת עקיפות דפדפן ו-DoH",
        desc: "אוכף מדיניות דפדפן וחוקי פיירוול (WFP / pf / nftables) כדי לחסום שרתי DNS חיצוניים ועוקפי VPN.",
      },
      {
        title: "פרטיות מוחלטת 100%",
        desc: "אין חשבונות, אין ענן, אין לוגים שנשלחים החוצה. הכל נשאר מקומית על המחשב שלך.",
      },
    ],
  },
  simulator: {
    eyebrow: "סימולטור אינטראקטיבי",
    title: "בחר את רמת ההגנה המתאימה לבית שלך",
    subtitle:
      "בדומה לרימון ואתרוג — רק חינמי, שקוף ובשליטה מלאה שלך. התאם את הרמה, בדוק בזמן אמת מה נחסם, והורד קובץ הגדרות מוכן.",
    levels: {
      basic: {
        name: "בסיסי",
        desc: "חסימת פורנוגרפיה, הימורים, נוזקות ופישינג + SafeSearch.",
      },
      family: {
        name: "משפחתי (מומלץ)",
        desc: "הגנה מקיפה לילדים ולבית כולל חסימת אלימות ושרתי עקיפה.",
      },
      strict: {
        name: "מחמיר / מיקוד",
        desc: "כולל חסימת רשתות חברתיות, משחקים וסטרימינג לריכוז מלא.",
      },
      custom: {
        name: "מותאם אישית",
        desc: "הפעל או כבה כל קטגוריה בנפרד לפי הצורך שלך.",
      },
    },
    categories: {
      adult: "תוכן למבוגרים ופורנוגרפיה",
      gambling: "הימורים",
      malware: "נוזקות, פישינג ומעקב",
      violence: "אלימות ותוכן קיצוני",
      vpn_bypass: "פרוקסי ושרתי עקיפה (DoH/VPN)",
      social: "רשתות חברתיות (TikTok, Instagram)",
      gaming: "אתרי משחקים",
      streaming: "סטרימינג ובידור",
    },
    previewTitle: "בדיקה בזמן אמת — איך המנוע יגיב:",
    statusBlocked: "חסום מקומית",
    statusSafeSearch: "SafeSearch כפוי",
    statusAllowed: "מותר",
    downloadConfig: "הורד shomer-config.json",
    downloadIosProfile: "הורד פרופיל iOS (.mobileconfig)",
    configDownloaded: "הקובץ ירד בהצלחה!",
  },
  lockMode: {
    eyebrow: "הגנה שקופה מפני הסרה (Tamper-Resistance)",
    title: "קל להתקנה — קשה לעקיפה ברגעי חולשה",
    subtitle:
      "בלי דלתות אחוריות סודיות ובלי התנהגות של רוגלה. אתה בוחר בעצמך את רמת הנעילה המתאימה לך או לילדים שלך:",
    modes: [
      {
        badge: "להורים ושותפי אחריות",
        title: "מפתח הורה / שותף (Guardian PIN)",
        desc: "קוד קריפטוגרפי מוצפן שנשמר אצל ההורה או חבר קרוב. בלי הקוד הזה לא ניתן להסיר את שומר או להנמיך את רמת הסינון.",
        command: "shomer lock-pin --pin 482910",
      },
      {
        badge: "לשליטה עצמית",
        title: "נעילת השהיית זמן (Time-Delay)",
        desc: "מגדירים מראש השהיה של 24–72 שעות. בקשת הסרה או פתיחת קטגוריה תיכנס לתוקף רק אחרי תום ההמתנה — שובר דחפים רגעיים.",
        command: "shomer lock-delay --hours 48",
      },
      {
        badge: "גלוי, נקי ושקוף",
        title: "הסרה מסודרת בכל עת (עם אישור)",
        desc: "אפס הסתרה, אפס וירוסים, 100% תואם Windows Defender. כשיש לך את הקוד או שההשהיה הסתיימה — פקודה אחת מסירה הכל נקי.",
        command: "shomer uninstall --pin 482910",
      },
    ],
  },
  download: {
    eyebrow: "זמין לכל המכשירים",
    title: "התקנה מהירה בכל מערכת הפעלה",
    subtitle:
      "בינארי יחיד, קליל ומהיר למחשבים — ופתרונות ייעודיים למובייל. הכל חינם וקוד פתוח.",
    detectedBadge: "זוהה במכשיר שלך",
    platforms: {
      windows: {
        name: "Windows",
        file: "shomer-windows-x64.exe",
        size: "~4.2 MB",
        note: "תואם Windows 10/11 (x64). חתימת קוד OSS דרך SignPath Foundation.",
        installCmd: "shomer.exe apply-policies && shomer.exe start",
        uninstallCmd: "shomer.exe uninstall --pin <YOUR_PIN>",
      },
      macos: {
        name: "macOS",
        file: "shomer-macos-arm64",
        size: "~3.9 MB",
        note: "תואם Apple Silicon & Intel. אוכף חוקי pf ו-DNS מקומי.",
        installCmd: "sudo ./shomer apply-policies && sudo ./shomer start",
        uninstallCmd: "sudo ./shomer uninstall --pin <YOUR_PIN>",
      },
      linux: {
        name: "Linux",
        file: "shomer-linux-x64",
        size: "~3.6 MB",
        note: "תואם Ubuntu, Debian, Fedora, Arch. משתלב עם nftables ו-systemd.",
        installCmd: "sudo ./shomer apply-policies && sudo ./shomer start",
        uninstallCmd: "sudo ./shomer uninstall --pin <YOUR_PIN>",
      },
      android: {
        name: "Android",
        file: "shomer-android.apk (בקרוב / שלב 4)",
        size: "VpnService מקומי",
        note: "סינון מקומי דרך Android VpnService ללא שרת חיצוני, או חיבור מיידי דרך Private DNS.",
        installCmd: "הגדרות > רשת ואינטרנט > Private DNS > family.cloudflare-dns.com",
        uninstallCmd: "הסרה רגילה או דרך נעילת הורה (Device Owner)",
      },
      ios: {
        name: "iOS / iPadOS",
        file: "shomer-family.mobileconfig",
        size: "~3 KB פרופיל",
        note: "פרופיל DNS מוצפן מיידי להורדה ישירה + אפליקציית FamilyControls (שלב 4).",
        installCmd: "הורד את הפרופיל > הגדרות > הפרופיל הורד > התקן",
        uninstallCmd: "הגדרות > כללי > VPN וניהול מכשירים > הסר פרופיל",
      },
    },
    installLabel: "הפעלה מהירה:",
    uninstallLabel: "הסרה מסודרת:",
    downloadBtn: "הורד עבור",
    copied: "הועתק!",
    copy: "העתק",
  },
  openSource: {
    eyebrow: "קהילה ושקיפות מלאה",
    title: "בנוי לקהילה, קוד פתוח ב-100%",
    subtitle:
      "הגנה על משפחות וילדים לא צריכה להיות מותרות. כל שורת קוד פתוחה לבדיקה, לשיפור ולתרומה.",
    cards: [
      {
        title: "רישיון MIT פתוח",
        desc: "כל אחד יכול לבדוק את הקוד, לקמפל לבד, ולתרום שיפורים או תרגומים נוספים.",
      },
      {
        title: "רשימות קהילתיות אמינות",
        desc: "עדכון אוטומטי מ-OISD NSFW, HaGeZi ו-UT1 Capitole — ללא תלות בחברה מסחרית.",
      },
      {
        title: "בלי פרסומות, בלי מנויים",
        desc: "אין גרסת Pro נעולה ואין איסוף מידע. כלי קהילתי נקי שנועד לעזור לאנשים.",
      },
    ],
  },
  footer: {
    tagline: "שומר (Shomer) — סינון תכנים חינמי, קוד פתוח ומקומי לכל המכשירים.",
    rights: "נבנה באהבה כתרומה לקהילה • רישיון MIT",
  },
};

export type Dictionary = typeof he;
