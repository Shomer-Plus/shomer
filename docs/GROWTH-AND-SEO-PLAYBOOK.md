# Shomer+ Organic Growth & SEO Playbook ($0 Budget)

> **Owner:** Eliyahu (`Shomer-Plus/shomer`)
> **Production URL:** `https://shomer-plus.onrender.com`
> **Related ADRs:** [ADR-0011](./adr/0011-bilingual-seo-and-structured-data.md) · [ADR-0012](./adr/0012-open-source-community-governance-and-site-reporting.md)

This playbook is a practical, zero-cost (`$0`) launch and organic growth runbook for getting Shomer+ indexed on Google, discovered by Israeli and global families, adopted by local B2B Resellers (phone shops & community technicians), and validated by our first 10 beta testers on the path to `v1.0.0`.

---

## 1. Google Search Console Verification & Sitemap Submission (15 Minutes)

Do this once right after deploying the SEO changes (`sitemap.xml`, `robots.txt`, `opengraph-image.tsx`, and `/guide`):

1. **Open Google Search Console:** Go to [search.google.com/search-console](https://search.google.com/search-console) and click **Add Property**.
2. **Choose URL Prefix:** Enter `https://shomer-plus.onrender.com`.
3. **Verify Ownership (HTML Meta Tag or HTML File):**
   - Copy the `<meta name="google-site-verification" content="..." />` token and add it to Next.js `metadata.verification.google` (or via `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`) and redeploy.
   - Click **Verify**.
4. **Submit Sitemap:**
   - In the left sidebar, open **Sitemaps**.
   - Enter `https://shomer-plus.onrender.com/sitemap.xml` and click **Submit**.
   - Confirm status shows **Success** and lists all public routes (`/`, `/guide`, `/support`, `/reseller`, `/dashboard`).
5. **Request Fast Indexing (URL Inspection):**
   - Paste `https://shomer-plus.onrender.com/` → click **Request Indexing**.
   - Paste `https://shomer-plus.onrender.com/guide` → click **Request Indexing**.
6. **Verify Rich Snippets & Social Cards:**
   - Test `/` and `/guide` in [Google Rich Results Test](https://search.google.com/test/rich-results) to confirm `SoftwareApplication`, `Organization`, and `FAQPage` JSON-LD are valid with 0 errors.
   - Test `https://shomer-plus.onrender.com` in WhatsApp / Telegram / [opengraph.xyz](https://www.opengraph.xyz/) to verify the `1200x630` OpenGraph card renders cleanly.

---

## 2. Bilingual Target Keywords & Zero-Cost Distribution Channels

### Target Keywords

| Audience | High-Intent Search Queries |
| :--- | :--- |
| **Hebrew (Israel — Families & Kosher Business)** | סינון אינטרנט חינם · חסימת אתרים לילדים חינם · סינון תכנים ללא תשלום · תחליף חינמי לרימון · תחליף לנטפרי · סינון אינטרנט למחשב ווינדוס · סינון וואטסאפ ערוצים אנדרואיד · מכשיר כשר לעסקים · סינון אתרים שבת וחג |
| **English (Global — Privacy & Open Source)** | free open source content filter · on-device DNS parental control · privacy-preserving family DNS filter · free Qustodio alternative · Windows DNS filter anti-lockout · Android Device Owner content filter · kosher business phone filter |

### GitHub Discoverability (5 Minutes)

In `Shomer-Plus/shomer` → **Settings → About → Topics**, add these exact GitHub Topics:

`content-filter` `dns-filter` `parental-control` `privacy` `open-source` `kosher-internet` `adblock` `oisd` `hagezi` `nextjs` `windows` `android` `mdm` `self-hosted`

### Organic Launch Channels & Share Templates

1. **WhatsApp & Telegram (Israeli Family / Community / Tech Groups):**
   > שלום לכולם! בניתי את **+Shomer** — סינון אינטרנט חינמי לחלוטין בקוד פתוח למחשב (Windows/Mac/Linux) ולטלפון (Android/iPhone).
   > ✅ עובד מקומית על המכשיר (בלי ענן, בלי היסטוריית גלישה, בלי דמי מנוי)
   > ✅ 645,000+ אתרים חסומים + הגנת ערוצים בוואטסאפ + זמני שבת ולימודים
   > ✅ מנגנון Anti-Lockout שמבטיח שהאינטרנט לא נתקע לעולם
   > אשמח מאוד למשוב ולבודקים ראשונים: https://shomer-plus.onrender.com

2. **Facebook Groups:**
   - Share in Israeli parenting groups, religious/traditional tech-help groups, and Israeli developer communities (e.g., *React / Next.js Israel*, *DevOps Israel*, *אבטחת מידע ישראל*) highlighting the **on-device `<1ms` DNS engine + Anti-Lockout Contract**.

3. **Reddit:**
   - `r/selfhosted`, `r/privacy`, `r/opensource`, `r/parenting`, `r/dotnet` (for the Windows `.NET 8` + `SIO_UDP_CONNRESET` Anti-Lockout engineering story).
   - Lead with technical honesty: *Show, don't hype* — link to benchmarks (`902K evals`, `0.35ms` warm cache, `0.000%` false positives across 126 banking/gov sites) and [`SECURITY.md`](../SECURITY.md).

4. **Hacker News (`Show HN`):**
   - Title idea: `Show HN: Shomer+ – Open-source, on-device DNS content filter with an Anti-Lockout contract`
   - Emphasize: Zero cloud proxy, zero browsing history, `SIO_UDP_CONNRESET` UDP resilience, guaranteed teardown on crash/uninstall, and single `DATABASE_URL` Postgres portability.

---

## 3. B2B Reseller Outreach Script (Hebrew — Phone Shops & Community Technicians)

Target local phone shops, computer repair technicians, and community IT coordinators who already install filters for customers and want a reliable, transparent, high-margin **Reseller** portal.

### WhatsApp / Direct Outreach Message (Hebrew)

> שלום [שם החנות / הטכנאי], שמי אליהו ואני מפתח מערכת סינון ישראלית חדשה בקוד פתוח בשם **+Shomer**.
>
> בנינו פורטל ייעודי לבעלי חנויות סלולר וטכנאים (**Reseller Portal**) שמאפשר:
> - התקנה מהירה של **Android Device Owner** (סריקת QR, חסימת חנות אפליקציות, הגנת ערוצי וואטסאפ ו-Private DNS בקליק) ו-**iOS Supervised Mode**.
> - פרופיל **עסקי כשר** מוכן (גוגל ללא תמונות, רשימת אפליקציות מאושרות לעבודה, בנקים ושירותים ישראליים ללא חסימות שווא).
> - מסירת מכשיר מסודרת ללקוח (Provisioning Handoff) + שליטה מרחוק בפרופילי ההגנה — **בלי לשמור היסטוריית גלישה של הלקוח**.
> - חבילת בסיס חינמית לחלוטין ללקוחות פרטיים, ומודל שותפים הוגן ושקוף לחנויות.
>
> אשמח להראות לך דמו של 3 דקות או לפתוח לך חשבון Reseller לבדיקה בחינם — מתאים שנדבר השבוע?
> https://shomer-plus.onrender.com/reseller

### Follow-Up Tip

- Offer to co-provision their **first 3 test Devices** together over a 10-minute call and immediately log any local Israeli app/site edge cases via [`.github/ISSUE_TEMPLATE/site_report.md`](../.github/ISSUE_TEMPLATE/site_report.md).

---

## 4. First 10 Beta Testers → `v1.0.0` Testimonials & Contributors

Goal: Recruit **10 real Households / Resellers** (mix of Windows, Android, and iOS) before tagging `v1.0.0`.

| Step | Action | Output |
| :--- | :--- | :--- |
| **1. Recruit (Days 1–7)** | Invite 5 personal contacts/families + 3 tech peers + 2 local phone technicians via the scripts above. | 10 active Devices across Windows, Android, and iOS. |
| **2. Guided Onboarding** | Send each tester `https://shomer-plus.onrender.com/guide` and ask them to time their setup and note any confusing step. | Friction log → quick UX/copy fixes. |
| **3. 7-Day Real-World Check-In** | Ask 3 short questions: *(a) Did any legitimate site/bank break? (b) Did internet speed feel normal? (c) Would you recommend it to a friend?* | False-positive fixes via `site_report.md` + verified stability. |
| **4. Convert to Testimonials** | Ask satisfied testers for a 1–2 sentence quote (first name + role, e.g., *"Father of 3, Jerusalem"* or *"Phone Shop Technician, Bnei Brak"*) to feature on `/` for `v1.0.0`. | Authentic social proof for launch. |
| **5. Convert to Contributors** | Invite technical testers to file their first `site_report.md` or small PR using [`CONTRIBUTING.md`](../CONTRIBUTING.md) and recognize them in `v1.0.0` release notes. | First wave of community open-source contributors. |
