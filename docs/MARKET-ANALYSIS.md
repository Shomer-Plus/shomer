# Shomer+ — Market Analysis & Honest Competitive Positioning
# שומר+ — ניתוח שוק ותחרות (ישראלי ובינלאומי)

> **Date / תאריך:** December 2026  
> **Scope / היקף:** Fact-based analysis of real-world pricing, business models, technical architectures, and user pain points across the Israeli kosher/religious filtering market and the global parental-control & DNS filtering market.

---

## Executive Summary (EN)

The content-protection market is split between two broken extremes:

1. **The Israeli Kosher/Religious Market (Rimon, NetFree, Hadran, Askan, Nativ):** Delivers strong cultural fit and—in the case of NetFree and Rimon—deep server-side image inspection, **but** imposes heavy recurring fees (₪15–₪150/month), expensive hardware lock-in (₪1,300–₪4,000+ for locked Samsung devices + ₪299–₪300 flashing fees + 12–18 month contracts), intrusive MITM SSL certificates that break modern Android apps, and modified ROMs that can break Google **Play Integrity** (banking apps, Bit, Google Wallet).
2. **The Global Market (NextDNS, Qustodio, Bark, CleanBrowsing):** Offers modern UX and cross-platform reach, **but** either lacks tamper-resistance on phones (DNS-only tools are bypassed in 10 seconds), charges \$50–\$105/year for invasive "Big Brother" surveillance that logs every message and URL (Qustodio/Bark), or has zero awareness of Israeli essentials (WhatsApp Channels vs. Chats, KosherTube, Israeli banks/HMOs/Gov.il, Shabbat schedules, Hebrew RTL).

**Shomer+ occupies the open, honest middle ground:** ₪0 / \$0 open-source core, zero hardware markup on any off-the-shelf Android phone via official Android Enterprise **Device Owner Mode** (preserving Play Integrity), zero browsing-history logging (`PrivacyBlockStats` aggregate counters only), WhatsApp **Channel Guard**, Israeli Essentials allowlisting, and 5-minute QR provisioning for local phone shops (**Resellers**).

At the same time, Shomer+ is **brutally transparent about what it does not do today**: it does not run a server-side MITM human image-review farm like NetFree, nor does it yet ship an Apple Developer MDM push certificate for Supervised iOS. We document both our genuine wins and incumbent advantages below so Households and Resellers can choose honestly.

---

## תקציר מנהלים (HE)

שוק סינון התכנים והגנת המכשירים מתחלק כיום בין שני קצוות בעייתיים:

1. **השוק הישראלי (אינטרנט רימון, נטפרי, הדרן, עסקן, נתיב):** מציע התאמה תרבותית חזקה וסינון עמוק (כולל בדיקת תמונות אנושית/AI בנטפרי וברימון), **אך** גובה מחיר כלכלי וטכני כבד: מנויים חודשיים מצטברים (15–150 ₪ לחודש), נעילת חומרה יקרה במכשירים "כשרים" (1,300–4,000+ ₪ למכשיר סמסונג + 300 ₪ דמי צריבה + התחייבות ל-18 חודשים), תעודות אבטחה (MITM) שמקשות על אפליקציות אנדרואיד מודרניות, ורומים משוכתבים שפוגעים לעיתים ב-**Google Play Integrity** (אפליקציות בנקים, ביט ו-Google Wallet).
2. **השוק העולמי (NextDNS, Qustodio, Bark, CleanBrowsing):** מציע חוויית משתמש מודרנית, **אך** סובל ממעקף קל בכלים מבוססי DNS בלבד, או מעלויות של \$50–\$105 לשנה על תוכנות ריגול פולשניות ששומרות היסטוריית גלישה והודעות בשרתי ענן (Qustodio/Bark) — וללא שום הבנה של הצרכים הישראליים (חסימת ערוצי וואטסאפ תוך שמירת צ'אטים, בנקים ישראליים, קופות חולים, זמני שבת ועברית RTL).

**שומר+ (Shomer+) מביא גישה פתוחה וישרה:** קוד פתוח ב-**0 ₪**, אפס "מס מכשיר כשר" (עובד על כל אנדרואיד רגיל מהחנות במצב **Device Owner Mode** רשמי של גוגל תוך שמירה מלאה על Play Integrity), אפס שמירת היסטוריית גלישה (`PrivacyBlockStats`), הגנת ערוצי וואטסאפ (**Channel Guard**), רשימת אתרים חיוניים לישראל, והקמה מהירה ב-5 דקות לחנויות סלולר וטכנאים (**Resellers**).

במקביל, אנו שקופים לחלוטין לגבי **היתרונות שעדיין קיימים למתחרים הוותיקים**: שומר+ אינו מפעיל מוקד בודקים אנושיים לתמונות בתוך אתרי חדשות כמו נטפרי, וטרם מחזיק בתעודת Apple Developer MDM רשמית ל-iOS. מסמך זה מציג השוואה עובדתית מלאה ללא הגזמות.

---

## 1. Israeli Market Analysis / ניתוח השוק הישראלי

| Provider / ספק | Real-World Pricing (2025–2026) | Business Model / מודל עסקי | Technical Approach / גישה טכנולוגית | Known User Pain Points / כאבי משתמשים מוכרים |
| :--- | :--- | :--- | :--- | :--- |
| **Internet Rimon** (אינטרנט רימון) | **Home ISP + Filter:** ₪119–₪150/mo (100–1000 Mbps fiber/copper).<br>**Mobile App (Rimon Mobile):** ~₪150–₪180/yr per device (~₪12.5–₪15/mo). | Bundled ISP + SHIELD filtering tiers; separate annual mobile filter subscription. | Network-level ISP inspection + AI image/text filtering (SHIELD); on-device mobile app/VPN. | Locked to Rimon as ISP for home filtering; occasional page slowdown and false-positive image blocking on news/work sites; mobile app can drain battery or conflict with OS updates. |
| **NetFree** (נטפרי) | **NetFree fee:** ₪15/mo (home) or ₪25/mo (cellular/VPN software).<br>**Separate ISP/SIM:** ₪20–₪50/mo (e.g., 019 Mobile 10–100GB: ₪25–₪50/mo; RL: ₪20+/mo).<br>**Total:** ~₪40–₪75/mo. | Non-profit filtering fee paid separately on top of certified ISPs (019, RL, etc.). | Deep HTTPS MITM proxy at ISP/VPN level + **24/7 human image reviewers** + hash cache. | Requires installing a **root CA certificate** (breaks many modern Android 7+ apps with "Connection not private" errors); waiting seconds/minutes for uncached images; no native device-level app/Play Store lock without pairing a third-party phone filter (e.g., Hadran + NetFree costs extra). |
| **Hadran** (הדרן) | **Hardware:** ₪800–₪1,200 (entry), ₪1,300–₪2,300 (mid-range Galaxy A), **₪2,500–₪4,000+** (Galaxy S / Ultra).<br>**Flashing existing device:** ~₪299 one-time.<br>**Monthly license:** ₪15.9/mo (Waze only) up to **₪39.9–₪49.9/mo** (full apps, 12–18 mo commitment).<br>**Add-ons:** Google Safer browser (+₪15/mo), NetFree (+₪59 setup + ₪20/mo). | Hardware markup + mandatory monthly license + long-term commitment contracts + paid add-ons. | Custom-flashed OS/ROM + proprietary app store (Badatz Bnei Brak certified). | **Very high total cost of ownership** (₪3,000–₪5,000+ over 2 years); modified OS can fail **Google Play Integrity** (breaking banks/Google Wallet); manufacturer warranty gaps after flashing; reported customer-support queues and battery drain on older models. |
| **Askan** (עסקן) | **Setup/flashing fee:** ~₪300 one-time (often bundled into new Samsung hardware).<br>**Monthly subscription:** **₪39.9–₪45/mo** (Pro/App tiers); one-time Waze-only tier available. | Samsung-only B2C/reseller hardware + monthly MDM subscription. | Samsung Knox / enterprise management layer (not a custom ROM flash). | **Samsung-only lock-in**; ~₪300 onboarding fee plus ₪40–₪45/mo recurring; restricted app store with waiting times for app approvals; high cumulative family cost. |
| **Nativ** (נתיב) | **PC software:** **₪49–₪59/mo** + ₪199 one-time installation fee.<br>**Protected smartphones:** ₪500–₪1,000+ (entry devices) + kosher cellular/filter subscription. | High-margin monthly software subscription + setup fees + quota-based site-opening model. | Installed endpoint software + protected ISP/closed-ROM mobile devices. | High monthly cost for PCs (₪588–₪708/yr + ₪199 setup); site-opening quotas require contacting support; browsing slowdowns on fast fiber connections; limited support hours compared to 24/7 needs. |

---

## 2. Global Market Analysis / ניתוח השוק העולמי

| Provider / ספק | Real-World Pricing (2025–2026) | Business Model / מודל עסקי | Technical Approach / גישה טכנולוגית | Known User Pain Points / כאבי משתמשים מוכרים |
| :--- | :--- | :--- | :--- | :--- |
| **NextDNS** | **Free:** \$0 (300,000 queries/mo — **stops filtering** silently when exceeded).<br>**Pro:** \$1.99/mo (\$19.90/yr).<br>**Business:** \$19.90/mo per 50 seats. | Freemium SaaS based on monthly DNS query cap. | Cloud DoH/DoT DNS resolver with customizable blocklists and optional logging. | **Easily bypassed** on unmanaged phones (change Private DNS or enable a VPN in 10 seconds); free tier fails-open after 300k queries; technical UI; no app allowlisting, no Play Store lock, no WhatsApp Channel Guard, no Hebrew/Israeli presets. |
| **Qustodio** | **Free:** \$0 (1 device, basic).<br>**Basic:** **\$59.95/yr** (up to 5 devices).<br>**Complete:** **\$104.95/yr** (unlimited devices) + optional \$12.99 Care Plus. | High-price annual parental-control subscription. | Heavy device-level agent + local VPN + cloud activity logging & GPS tracking. | **Invasive surveillance** (logs full browsing history, even incognito attempts — erodes trust with adults/teens); expensive yearly renewal; heavy mobile battery drain; bypassable via Safe Mode or uninstall attempts without Device Owner Mode. |
| **Bark** | **Bark Jr:** \$5/mo (\$49/yr).<br>**Bark Premium:** **\$14/mo (\$99/yr)**.<br>**Bark Phone:** \$360 upfront + **\$49–\$59/mo** (carrier + filter). | Subscription AI surveillance + proprietary locked hardware/carrier bundle. | Cloud AI scanning of texts, emails, and 30+ social apps for cyberbullying/grooming alerts. | **Privacy-invasive** (parses and stores private chats/messages for AI); alert fatigue and false positives; clunky Android sideloading/iOS desktop sync; built for American teen monitoring, not kosher/self-protection or Israeli banking/WhatsApp workflows. |
| **CleanBrowsing** | **Free:** \$0 (fixed public Family/Adult IPs, no customization).<br>**Paid (Families):** **\$75/yr** (up to 25 devices).<br>**MSP Partner:** \$750+/yr. | Free public DNS funnel into paid custom-policy DNS plans. | Cloud DNS filtering (DoH/DoT/DNSCrypt) with category presets & SafeSearch enforcement. | Rigid free tier (no custom allow/deny or schedules); paid tier is \$75/yr for DNS-only; same **easy bypass vector** on phones (DNS change / VPN) without OS-level Device Owner enforcement; zero Israeli/kosher ecosystem support. |

---

## 3. Brutally Honest Assessment: Shomer+ vs. Incumbents
## הערכה כנה וללא ייפוי: איפה שומר+ מנצח ואיפה המתחרים עדיין מובילים

### Where Shomer+ Genuinely Wins Today / איפה שומר+ מנצח בגדול כבר היום

| Advantage / יתרון | Shomer+ Today | Incumbent Reality |
| :--- | :--- | :--- |
| **Cost (עלות)** | **₪0 / \$0 open-source core** (self-hostable or free community tier; optional sustainable B2B Reseller seats). | ₪480–₪1,800+/year in recurring filter subscriptions + ₪200–₪300 setup fees. |
| **Zero Hardware Markup (אפס מס חומרה)** | Buy **any** standard Android phone anywhere (even Eilat/retail) and provision it in 5 minutes via official **Device Owner Mode**. | Locked kosher phones cost **₪1,300–₪4,000+** with hardware markups, 12–18 month contracts, and Samsung-only or custom-ROM lock-in. |
| **Play Integrity & Banking (בנקים ו-Bit)** | Uses official Android Enterprise `DevicePolicyManager` APIs on stock unrooted Android — **Google Play Integrity stays 100% intact** (Israeli banks, Bit, Google Wallet work). | Custom-flashed ROMs frequently break Play Integrity or fail on banking/government apps. |
| **Zero-Log Privacy (פרטיות מלאה)** | **`PrivacyBlockStats`:** Only aggregate per-category block counters are stored; **never** logs allowed domains, URLs, search queries, or chat messages. | Qustodio & Bark log full browsing histories and scan private messages; MITM ISPs terminate and inspect all HTTPS traffic on remote servers. |
| **WhatsApp Channel Guard & KosherTube** | Native Android `ChannelGuardService` blocks WhatsApp **Channels/Updates** while keeping **Chats & Calls** working; one-click **KosherTube** toggle + curated **Israeli Essentials** allowlist (Banks, HMOs, Waze, Gov.il). | Global tools have no concept of WhatsApp Channels vs. Chats or Israeli essentials; Israeli ROMs often block WhatsApp entirely or charge extra tiers. |
| **Anti-Lockout Safety & Emergency Reset** | Strict **Anti-Lockout Contract** (Windows Bind-Before-Lock + guaranteed teardown; Android 1-tap **Emergency Reset** cleanly clears `DeviceOwnerHardening` and restores network). | Support queues and locked devices leave users stranded when a filter breaks connectivity. |
| **5-Minute B2B Shop Provisioning (חנויות וטכנאים)** | Multi-tenant **Reseller** portal with QR/ADB **Provisioning Sessions** — local phone shops can provision customer devices fairly without predatory hardware markups. | Closed proprietary reseller franchises with rigid hardware/contract lock-in. |

---

### Where Incumbents Still Hold an Edge (And How Shomer+ Mitigates Honestly)
### איפה למתחרים הוותיקים עדיין יש יתרון (ואיך שומר+ מתמודד עם זה בשקיפות)

| Incumbent Edge / יתרון המתחרים | Honest Reality / המציאות הכנה | Shomer+ Mitigation & Roadmap / המענה השקוף של שומר+ |
| :--- | :--- | :--- |
| **In-Page Image Filtering (NetFree / Rimon)** | NetFree (human reviewers + cache) and Rimon (SHIELD AI) run server-side HTTPS MITM proxies that inspect and blur individual immodest images *inside* otherwise-allowed news or shopping sites (e.g., Ynet, Amazon). DNS + Device Owner filtering **cannot** selectively blur one image inside an allowed HTTPS page. | 1. **Honest Disclaimer:** Shomer+ clearly states it is DNS + OS-level protection, not an HTTPS MITM image-blurring proxy.<br>2. **Deterministic Block-All-Images Option:** For strict Protection Profiles, Shomer+ offers a deterministic image-blocking / strict-domain mode (blocking image CDNs or news portals outright) rather than promising magical AI filtering that leaks.<br>3. **Zero MITM Breakage:** Users avoid root CA certificate errors and keep full end-to-end TLS security. |
| **Official Apple MDM Push Certificate (iOS Supervised Mode)** | Commercial MDM providers hold an active paid Apple Developer Enterprise / MDM Push Certificate (`APNs`) to push live remote policy updates to Supervised iPhones/iPads. | Shomer+'s iOS Supervised MDM architecture (`NanoMDM`, ADR-0003) is designed and ready, but requires a community-funded Apple Developer / MDM certificate (\$99/yr + Apple Business Manager approval). Until funded, iOS users can use Shomer+ DNS profiles, while **Android Device Owner Mode** and **Windows Desktop** are 100% production-ready today. |
| **Rabbinical Certification / Badatz Stamp (הכשר בד"ץ)** | Hadran, NetFree, and Nativ carry formal rabbinical committee stamps required by certain Haredi schools and institutions. | Shomer+ focuses on technical transparency (open-source auditable code) and welcomes community/institutional review, without claiming a formal Badatz stamp it does not hold. |

---

## 4. Target Audience Fit Matrix / מטריצת התאמה לקהלי יעד

Who gets **massive, life-changing value from Shomer+ TODAY** vs. who should still consider an incumbent?

| Audience Segment / קהל יעד | Fit Today / התאמה היום | Why / למה? | Recommended Path / מסלול מומלץ |
| :--- | :---: | :--- | :--- |
| **1. Budget-Conscious Families & Young Adults (Self-Protection)**<br>משפחות וצעירים המחפשים הגנה עצמית חינמית | **EXCELLENT (10/10)** | Saves ₪600–₪1,800/year immediately. Protects Windows PCs and Android phones with zero browsing-history surveillance (`PrivacyBlockStats`), Quiet Hours / Shabbat schedules, and PIN/Time-Delay **Policy Lock**. | Install Windows Desktop agent + Android APK (Path A or B) + Free Household Dashboard. |
| **2. Business Users Wanting a Clean Kosher Phone on Their Own Android**<br>אנשי עסקים הרוצים סמארטפון עסקי כשר בלי נעילת חומרה ב-3,700 ₪ | **EXCELLENT (10/10)** | Eliminates the ₪3,500+ locked-phone trap. Keeps **WhatsApp Chats**, **Waze**, **Israeli Banks**, **Bit**, and **HMOs** working (Play Integrity intact), while blocking Play Store, TikTok, YouTube, adult sites, and **WhatsApp Channels** via **Device Owner Mode**. | Buy any standard Android phone → Provision in **Device Owner Mode** (Path B) with `Kosher Business` Protection Profile. |
| **3. Local Phone Shops & Community Technicians (Resellers)**<br>חנויות סלולר וטכנאים קהילתיים | **EXCELLENT (9.5/10)** | Provision any customer's Android device in 5 minutes via QR/ADB **Provisioning Sessions**, manage multiple **Households** from one **Reseller** console, and offer fair, transparent service without franchise lock-in. | Register as a Shomer+ **Reseller** and use the 5-minute Device Owner provisioning workflow. |
| **4. Users Requiring Live Human Image Filtering Inside Open News/Shopping Sites**<br>משתמשים שחייבים סינון תמונות אנושי בתוך אתרי חדשות וקניות פתוחים | **PARTIAL — Use NetFree/Rimon** | If your workflow requires browsing open mainstream news or e-commerce sites with selective per-image blurring, NetFree's human-review MITM proxy is still the gold standard. | Use NetFree/Rimon for MITM image filtering (optionally alongside Shomer+ on Android for Device Owner app/Play Store & WhatsApp Channel locking). |
| **5. Institutions Requiring Official Apple MDM Supervised iPhones Today**<br>מוסדות הזקוקים ל-MDM מלא לאייפונים היום | **COMING SOON (Cert Pending)** | Awaits community-funded Apple MDM Push Certificate for full remote Supervised Mode. | Use Shomer+ for Windows & Android today; join the community funding path for iOS MDM certification. |
