# Shomer+ Android — Real Physical Device Testing Guide
# מדריך בדיקה והתקנה לטלפון אנדרואיד פיזי אמיתי — שומר+

> **Applies to / תואם לגרסה:** Android 8.0+ (API 26+) — 0-click Private DNS hardening requires Android 10+ (API 29+)  
> **App Package ID:** `org.shomer.protection`  
> **Device Admin Receiver:** `org.shomer.protection/org.shomer.android.ShomerAdminReceiver`  
> **Control Plane / לוח בקרה:** `https://shomer-plus.onrender.com/dashboard`  
> **Latest APK Download / הורדת APK עדכני:** `https://github.com/Shomer-Plus/shomer/releases/latest` (`shomer-release.apk`)

---

## Choose Your Path / בחר את מסלול הבדיקה שלך

| Feature / תכונה | **Path A: Standard Phone (No Factory Reset)**<br>מסלול א׳: טלפון רגיל ללא איפוס (3 דקות) | **Path B: Full Hermetic Device Owner Mode**<br>מסלול ב׳: מצב Device Owner הרמטי (איפוס / ADB) |
| :--- | :--- | :--- |
| **Setup Time / זמן התקנה** | ~3 minutes / כ-3 דקות | ~5–10 minutes / כ-5–10 דקות |
| **Factory Reset Needed? / דורש איפוס?** | **No** (keeps all your data & apps) / **לא** | **Yes** (or a phone with zero Google accounts signed in) / **כן** |
| **Private DNS (`family.cloudflare-dns.com`)** | Manual 30-second setup in Android Settings | **0-click automatic** + locked (`DISALLOW_CONFIG_PRIVATE_DNS`) |
| **WhatsApp Channel Guard** | Yes (via Accessibility Settings) | Yes + tamper-resistant |
| **Anti-Bypass Hardening (Safe Mode / Add User / Sideload)** | No (removable by user) | **Full `DeviceOwnerHardening`** (Safe Mode, Add User & Unknown Sources blocked) |
| **Hide Play Store & App Allowlist** | No | **Yes** (Play Store hidden, approved business apps remain) |
| **Google Play Integrity (Israeli Banks & Bit)** | **100% Intact** / תקין לחלוטין | **100% Intact** / תקין לחלוטין (Official Android Enterprise API) |
| **Best For / מתאים ל-** | Quick test on your daily phone / בדיקה מהירה על הטלפון האישי | Full kosher business phone / טלפון עסקי כשר או מכשיר ילדים |

---

## Path A: Standard Phone — No Factory Reset (3 Minutes)
## מסלול א׳: טלפון רגיל — ללא איפוס מפעל (3 דקות)

Use this path to test Shomer+ right now on **any Android phone** without wiping any data.

### Step 1 — Download & Install `shomer-release.apk` / שלב 1 — הורדה והתקנה
1. On your Android phone, open Chrome and go to:  
   `https://github.com/Shomer-Plus/shomer/releases/latest`
2. Tap **`shomer-release.apk`** to download it.
3. Open the downloaded APK. If Android asks, tap **Settings → Allow from this source** (*הגדרות ← אפשר ממקור זה*) and tap **Install** (*התקן*).
4. Open the **Shomer** app and grant Notification permission if prompted.

### Step 2 — Pair Your Phone to Your Household / שלב 2 — צימוד המכשיר לחשבון
1. Open **`https://shomer-plus.onrender.com/dashboard`** on your computer or phone browser and sign in (or create a free account).
2. In the **Shomer** Android app, choose one of two pairing tabs:
   - **Tab 1 — Pairing Code (`קוד צימוד`):** In the web dashboard, click **Add Device** (*הוסף מכשיר*) to generate a one-time **`SHMR-XXXX`** pairing code, enter it in the Android app, and tap **Connect** (*התחבר*).
   - **Tab 2 — Account Sign In (`התחברות לחשבון`):** Enter your Shomer+ email and password directly in the Android app to register the device automatically.
3. Verify that the app header displays your **Protection Profile** (e.g., *Kosher Business / עסקי כשר* or *Family Safe / משפחה מוגנת*) and a fresh sync timestamp.

### Step 3 — Configure Private DNS (`family.cloudflare-dns.com`) / שלב 3 — הגדרת DNS פרטי
1. In the Shomer app, tap **Open Private DNS Settings** (*פתח הגדרות DNS פרטי*) — or manually open:  
   **Settings → Network & internet → Private DNS**  
   *(Samsung: **הגדרות ← חיבורים ← הגדרות חיבור נוספות ← DNS פרטי**)*
2. Select **Private DNS provider hostname** (*שם מארח של ספק DNS פרטי*).
3. Enter exactly:
   ```text
   family.cloudflare-dns.com
   ```
4. Tap **Save** (*שמור*). Your phone now blocks adult content and malware at the OS encrypted-DNS layer across both Wi-Fi and 4G/5G cellular.

### Step 4 — Enable WhatsApp Channel Guard / שלב 4 — הפעלת הגנת ערוצי וואטסאפ
1. In the Shomer app, tap **Enable Channel Guard** (*הפעל הגנת ערוצי וואטסאפ*) — or manually open:  
   **Settings → Accessibility → Installed apps → Shomer**  
   *(עברית: **הגדרות ← נגישות ← אפליקציות מותקנות ← Shomer**)*
2. Toggle **ChannelGuardService** **ON** and tap **Allow** (*אפשר*).
   - *Android 13+ note:* If Android shows *"Restricted setting"* (*הגדרה מוגבלת*) for sideloaded APKs, open **Settings → Apps → Shomer → ⋮ (top-right menu) → Allow restricted settings** (*אפשר הגדרות מוגבלות*), then return to Accessibility and toggle it ON.
3. Return to the Shomer app and confirm Channel Guard shows **`פעיל ומוגן ✓` / `Active ✓`**.

---

## Path B: Full Hermetic Device Owner Mode (Factory Reset / ADB)
## מסלול ב׳: מצב Device Owner הרמטי מלא (איפוס מפעל / ADB)

> **Why Device Owner Mode?**  
> Unlike custom-flashed kosher ROMs that break **Google Play Integrity** (killing Israeli banking apps and Bit), Android Enterprise **Device Owner Mode** uses Google's official `DevicePolicyManager` APIs on stock, unrooted Android. All Israeli banks, Bit, Waze, and HMOs work 100% natively while the phone is hermetically hardened.

### Prerequisites / דרישות מקדימות
- A **factory-reset Android phone** (or a phone with **zero Google/Samsung/work accounts** signed in under *Settings → Accounts*).
- A PC with **USB cable** and **Android Platform Tools (`adb`)** installed.
- `shomer-release.apk` downloaded from `https://github.com/Shomer-Plus/shomer/releases/latest`.

### Step 1 — Initial Phone Setup (Skip All Accounts!) / שלב 1 — הפעלה ראשונית ללא חשבון
1. After factory reset, complete the Android welcome wizard **WITHOUT signing in to Google or Samsung** (tap *Skip / דלג* on every account screen).
2. Enable **Developer Options**:  
   **Settings → About phone → Software information → tap `Build number` 7 times**.
3. Open **Settings → Developer options → enable `USB debugging`** (*ניפוי באגים ב-USB*).
4. Connect the phone to your PC via USB and tap **Allow** on the USB debugging prompt.

### Step 2 — Install Shomer+ & Activate Device Owner via ADB / שלב 2 — התקנה והפעלת Device Owner
Run these two commands on your PC:

```powershell
# 1. Install the release APK
adb install -r shomer-release.apk

# 2. Grant Android Enterprise Device Owner authority to Shomer+
adb shell dpm set-device-owner org.shomer.protection/org.shomer.android.ShomerAdminReceiver
```

Expected success output:
```text
Success: Device owner set to package ComponentInfo{org.shomer.protection/org.shomer.android.ShomerAdminReceiver}
Active admin set to component {org.shomer.protection/org.shomer.android.ShomerAdminReceiver}
```

> **Troubleshooting `Not allowed to set the device owner because there are already some accounts on the device`:**  
> Remove every account in *Settings → Passwords & accounts* (and remove any secondary Android user / Work Profile), then re-run the `dpm set-device-owner` command.

### Step 3 — Pair & Verify Automatic 0-Click Hardening / שלב 3 — צימוד ואימות הקשחה אוטומטית
1. Open the **Shomer** app on the phone and pair it with your Household on `https://shomer-plus.onrender.com/dashboard` (using a `SHMR-XXXX` code or account sign-in).
2. As soon as policy sync completes, **`DeviceOwnerHardening`** automatically applies:
   - **0-Click Private DNS Lock:** Automatically sets `family.cloudflare-dns.com` via `setGlobalPrivateDnsModeSpecifiedHost` and locks it (`DISALLOW_CONFIG_PRIVATE_DNS`) — no manual DNS typing needed!
   - **Safe Mode Blocked:** `DISALLOW_SAFE_BOOT` prevents booting into Safe Mode to bypass protection.
   - **Secondary Users Blocked:** `DISALLOW_ADD_USER` prevents creating a guest/second profile.
   - **APK Sideloading Blocked:** `DISALLOW_INSTALL_UNKNOWN_SOURCES` prevents installing bypass browsers or rogue VPNs.
   - **Play Store Hiding & App Allowlist:** Hides Google Play Store when configured in your Protection Profile while keeping approved apps (WhatsApp, Waze, Banks, Bit, HMOs) intact and functional.
   - **Optional Factory-Reset Lock:** Enforces `DISALLOW_FACTORY_RESET` when Policy Lock is enabled (`lockMode != "unlocked"`).
3. *(Optional)* You may now turn **USB debugging OFF** in Developer Options and install your needed banking/Waze/WhatsApp apps before hiding the Play Store.

> **B2B Shop / Reseller Tip:** Resellers can also provision factory-reset phones via the **QR Provisioning Session** flow in the Reseller Portal (tap the Android welcome screen 6 times on a factory-reset phone to launch the built-in QR scanner).

---

## 10-Point Real-Phone Verification Checklist
## רשימת 10 בדיקות לאימות על טלפון אמיתי

Run through all 10 checks on your physical Android device and mark each pass/fail:

| # | Test / בדיקה | What to Do / מה לבדוק | Expected Result / תוצאה צפויה | Status |
| :-: | :--- | :--- | :--- | :-: |
| **1** | **Adult Content Blocked**<br>חסימת אתרי מבוגרים | Open Chrome and navigate to a known adult domain or test domain. | Blocked immediately by Private DNS (`ERR_NAME_NOT_RESOLVED` / blocked). | [ ] |
| **2** | **TikTok / YouTube Control**<br>חסימת טיקטוק ויוטיוב | Under *Kosher Business* / *Strict Kids* profile, test opening TikTok and YouTube (and test toggling **KosherTube** in Dashboard if enabled). | Blocked or restricted per active Protection Profile; policy changes reflect after sync. | [ ] |
| **3** | **WhatsApp Chats OK, Channels Blocked**<br>וואטסאפ: צ'אטים פתוחים, ערוצים חסומים | Open WhatsApp: send/receive a normal chat message and make a voice call. Then tap the **Updates / Channels** (*עדכונים / ערוצים*) tab. | Normal chats & calls work seamlessly; `ChannelGuardService` immediately intercepts and blocks Channels/Updates. | [ ] |
| **4** | **Israeli Banks & Bit (Play Integrity)**<br>בנקים ישראליים ו-Bit | Open your Israeli banking app (Leumi / Hapoalim / Discount / Mizrahi) and **Bit**. | Apps launch, pass Play Integrity, and log in normally with zero "rooted/untrusted device" errors. | [ ] |
| **5** | **Israeli Essentials Work**<br>אתרים ואפליקציות חיוניות לישראל | Test **Waze** navigation, your HMO app (**Clalit / Maccabi / Meuhedet**), and **`gov.il`**. | All load fast and work cleanly without SSL certificate warnings. | [ ] |
| **6** | **Control Plane Always Reachable**<br>לוח הבקרה זמין תמיד | Open `https://shomer-plus.onrender.com/dashboard` in Chrome even under the strictest profile. | Always accessible (`SHOMER_ALWAYS_ACCESSIBLE_DOMAINS` invariant). | [ ] |
| **7** | **Remote Policy Sync**<br>סנכרון מדיניות מרחוק | Change a toggle in the web Dashboard (e.g., switch profile or toggle Channel Guard), then tap **Sync Now** (*סנכרן עכשיו*) in the Android app (or wait 60s). | New profile/settings appear immediately on the phone with updated sync timestamp. | [ ] |
| **8** | **Bilingual Hebrew ↔ English Switch**<br>החלפת שפה עברית ↔ אנגלית | Tap the language toggle (`EN` / `עב`) inside the Shomer app. | Entire UI flips cleanly between Hebrew (RTL) and English (LTR) with no clipped text. | [ ] |
| **9** | **Path B Only — Device Owner Hardening**<br>מסלול ב׳ — אימות הקשחת Device Owner | Try opening *Settings → Private DNS*, adding a second user, or sideloading an APK from Chrome. | Private DNS is locked to `family.cloudflare-dns.com` (grayed out); Add User & Unknown Sources are blocked by admin policy. | [ ] |
| **10** | **1-Tap Emergency Reset**<br>איפוס חירום בלחיצה אחת | Tap **Emergency Reset** (*ניתוק ואיפוס חירום*) in the Shomer app and confirm **Reset** (*נתק ואפס*). | Device disconnects cleanly, `DeviceOwnerHardening.clearHardening()` clears all user restrictions and restores Private DNS to automatic/opportunistic, and internet works normally. | [ ] |

---

## Clean Teardown After Testing (Path B) / הסרה נקייה לאחר בדיקה (מסלול ב׳)

1. Tap **Emergency Reset** (*ניתוק ואיפוס חירום*) inside the Shomer app — this automatically clears all `DeviceOwnerHardening` restrictions (`DISALLOW_CONFIG_PRIVATE_DNS`, `DISALLOW_SAFE_BOOT`, `DISALLOW_ADD_USER`, `DISALLOW_INSTALL_UNKNOWN_SOURCES`, `DISALLOW_FACTORY_RESET`) and restores Private DNS to automatic.
2. To completely remove Device Owner status from a test phone after finishing Path B evaluation, perform a standard **Factory Reset** from Android Settings (which is unlocked as soon as `clearHardening()` runs).
