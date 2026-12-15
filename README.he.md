<div dir="rtl" align="center">

# Shomer+ (שומר+)

**סינון תוכן חינמי, בקוד פתוח, ישירות על המכשיר — למשפחות, יחידים וחנויות סלולר**

[English](./README.md) · [האפליקציה באוויר](https://shomer-plus.onrender.com) · [ארכיטקטורה](./docs/architecture.md) · [מסמכי ADR](./docs/adr/) · [תרומה לפרויקט](./CONTRIBUTING.md)

[![CI & Auto-Deploy](https://github.com/Shomer-Plus/shomer/actions/workflows/ci.yml/badge.svg)](https://github.com/Shomer-Plus/shomer/actions/workflows/ci.yml)
[![Build Android APK](https://github.com/Shomer-Plus/shomer/actions/workflows/build-android.yml/badge.svg)](https://github.com/Shomer-Plus/shomer/actions/workflows/build-android.yml)
[![Latest Release](https://img.shields.io/github/v/release/Shomer-Plus/shomer?color=10b981)](https://github.com/Shomer-Plus/shomer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-0ea5e9.svg)](./LICENSE)
[![Automated Tests](https://img.shields.io/badge/Tests-87%20passing-10b981.svg)](./apps/web/tests)

</div>

---

<div dir="rtl">

## למה Shomer+?

שירותי סינון מסחריים גובים תשלום חודשי קבוע, מעבירים את כל תעבורת האינטרנט של הבית דרך שרתי פרוקסי סגורים בענן, כובלים אתכם לחומרה ייעודית, ולעיתים קרובות מנתקים את האינטרנט לגמרי בעת הסרה או תקלה.

**Shomer+ נבנה סביב ארבעה עקרונות ברזל:**

- **חינמי לתמיד לכל מי שזקוק להגנה** — קוד פתוח ברישיון MIT, זמין לשימוש חופשי ב-[shomer-plus.onrender.com](https://shomer-plus.onrender.com) או לאירוח עצמי על כל שרת PostgreSQL.
- **פרטיות מלאה על המכשיר (100% On-Device)** — הסינון פועל מקומית על המכשיר (`< 1ms` במטמון DNS) עם מעל 645,000 כללי קוד פתוח (OISD ו-HaGeZi). ללא שרת פרוקסי בענן, וללא שמירת היסטוריית גלישה, כתובות URL או חיפושים.
- **ללא נעילת חומרה** — עובד על המכשירים שכבר יש לכם: Windows, Android (כולל Device Owner), iPhone/iPad, macOS ו-Linux.
- **התחייבות Anti-Lockout (אפס ניתוקי רשת)** — לקוח ה-Windows מוודא פענוח DNS מקומי תקין *לפני* שינוי הגדרות רשת, תומך בגיבוי שרתים, משחזר DHCP/חומת אש אוטומטית ביציאה/קריסה/הסרה, ומספק כפתור **איפוס רשת בחירום** בלחיצה אחת מכל מקום.

---

## יכולות מרכזיות

| יכולת | מה היא עושה |
| :--- | :--- |
| **פרופילי הגנה (Protection Profiles)** | פרופילים מוכנים ומותאמים אישית (*כשר מהודר לעסקים*, *משפחה בטוחה*, *מיקוד אישי*) לניהול קטגוריות, SafeSearch, אפליקציות מורשות ורשימות היתר/חסימה. |
| **מגן ערוצי WhatsApp** | חוסם ערוצים, סטטוסים וקהילות בוואטסאפ באנדרואיד תוך שמירה מלאה על שיחות פרטיות, הודעות קוליות וקבוצות משפחתיות. |
| **KosherTube Only** | מגביל את YouTube לערוצים מאושרים וחינוכיים בלבד, וחוסם Shorts, המלצות וגלילה אינסופית. |
| **מדיניות תמונות דטרמיניסטית** | אכיפת SafeSearch, חסימת חיפוש תמונות ובקרת מדיה ברמת הדומיין — בלי הזרקת תעודות אבטחה (MITM) מסוכנות. |
| **שעות שקט ולוחות שבת וחג** | חלונות זמן מקומיים הפועלים גם אופליין (שינה, לימודים, שבת וחג) מבלי לחסום לעולם שירותי חירום או אתרים חיוניים. |
| **רשימת היתר חיונית לישראל** | אפס חסימות שווא לבנקים ישראליים, קופות חולים, Gov.il, שירותי חירום ותחבורה ציבורית. |
| **סטטיסטיקת חסימות שומרת פרטיות** | מונים מספריים מצרפיים לפי קטגוריה בלבד (`adult`, `gambling`, `malware`, `social`, `youtube`, `images`, `custom`) — איסור מוחלט על שמירת אתרים מורשים או היסטוריה. |
| **אשף QR לחנויות סלולר (B2B Reseller)** | תהליך הקמה מודרך לחנויות וטכנאים לצריבת מצב Device Owner באנדרואיד באמצעות QR ב-6 הקשות וניהול מרוכז של משקי בית. |

---

## השוואה כנה

אנחנו מאמינים בשקיפות מלאה — גם ביתרונות וגם בפשרות ההנדסיות.

| פרמטר | Shomer+ (קוד פתוח, על המכשיר) | סינונים בתשלום (חומרה / פרוקסי בענן) |
| :--- | :--- | :--- |
| **עלות** | **חינם לתמיד** (MIT) · אירוח עצמי או ענן ב-`$0` | `$10–$30` לחודש למכשיר + עלויות חומרה/התקנה |
| **פרטיות ומהירות** | **100% על המכשיר** (`0.35ms`); שום תעבורה לא נשלחת לענן | כל התעבורה עוברת דרך שרתי פרוקסי (TLS MITM) |
| **בטיחות רשת (Anti-Lockout)** | בדיקת DNS לפני נעילה, שחזור מובטח ואיפוס חירום בלחיצה | דרייברים/VPN קנייניים עלולים לנתק את האינטרנט בתקלה |
| **תלות בחומרה** | עובד על Windows, Android, iPhone, macOS ו-Linux קיימים | לרוב דורש מכשירים צרובים או נתבים נעולים |
| **טשטוש תמונות AI בתוך דפים** | **פשרה:** לא מבוצע (אין פיענוח TLS MITM לתוכן הדף) | נתמך באמצעות יירוט תעבורה ומודלי AI בענן/במכשיר |
| **סינון נתיבי URL עמוקים ב-HTTPS** | **פשרה:** אכיפה ברמת דומיין, DNS, SafeSearch ואפליקציות | מאפשר סריקת נתיבי URL ותוכן דף מלא דרך תעודת Root CA |
| **עמידות בפני עקיפה** | גבוהה מאוד ב-Android Device Owner, iOS Supervised MDM ונועלי מדיניות (PIN / השהיה) | גבוהה מאוד בקושחה ייעודית צרובה |

---

## התחלה מהירה (פיתוח מקומי ב-3 פקודות)

> **דרישות מקדימות:** Node.js 22+, `pnpm` ו-Docker Desktop.

</div>

```bash
# 1. הפעלת מסד נתונים PostgreSQL 16 מקומי (פורט 5439)
docker compose up -d postgres

# 2. התקנת חבילות ללוח הבקרה
cd apps/web && pnpm install

# 3. הפעלת לוח הבקרה (ובדיקת כל 87 הבדיקות האוטומטיות)
pnpm dev
```

```bash
# הרצת כלל הבדיקות האוטומטיות (Unit + Integration מול Postgres)
cd apps/web && pnpm test
```

<div dir="rtl">

---

## תיעוד וממשל קוד פתוח

- [`GLOSSARY.md`](./GLOSSARY.md) — מילון מונחים רשמי של המערכת
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — מדריך תרומה, TDD וגבולות ארכיטקטורה
- [`SECURITY.md`](./SECURITY.md) — מדיניות אבטחה, פרטיות ועקרונות Anti-Lockout
- [`docs/PROGRESS.md`](./docs/PROGRESS.md) — סטטוס פיתוח ואבני דרך
- [`docs/adr/`](./docs/adr/) — 12 מסמכי החלטות ארכיטקטורה (`0001`–`0012`)
- [`docs/MARKET-ANALYSIS.md`](./docs/MARKET-ANALYSIS.md) — ניתוח שוק ומיצוב אסטרטגי
- [`docs/ANDROID-DEVICE-TESTING-GUIDE.md`](./docs/ANDROID-DEVICE-TESTING-GUIDE.md) — מדריך בדיקה והקמה של Android Device Owner
- [`docs/GROWTH-AND-SEO-PLAYBOOK.md`](./docs/GROWTH-AND-SEO-PLAYBOOK.md) — אסטרטגיית צמיחה ו-SEO דו-לשוני

## רישיון

MIT — ראו [`LICENSE`](./LICENSE).

</div>
