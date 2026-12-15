# Research 01: `$0` Trusted Package Distribution & Zero-Warning Code Signing

> **Goal:** Make Shomer+ installable on Android and Windows as a **trusted, verified, zero-friction open-source application at `$0` cost**, using the exact playbooks of top open-source projects (RethinkDNS, NetGuard, AdAway, Signal, Syncthing, SQLiteBrowser).

---

## 1. Windows: `$0` Authentic Code Signing (SignPath Foundation) & Winget

### The Problem
Unsigned Windows installers (`ShomerSetup.exe`) trigger Windows SmartScreen (*"Windows protected your PC — Unknown publisher"*). Commercial EV/OV code-signing certificates cost `$250–$600/year` and require hardware USB tokens that break CI/CD.

### The `$0` Industry Solution: **SignPath Foundation** (`https://signpath.org`)
- **What it is:** A non-profit foundation that provides **100% FREE authentic code-signing certificates** to qualifying open-source projects via a cloud HSM integrated directly with **GitHub Actions**.
- **Used by:** DB Browser for SQLite, ShareX, KeePassXC-ecosystem tools, and dozens of major OSS projects.
- **Eligibility Requirements (Shomer+ already meets almost all!):**
  1. Public OSI-approved open-source license (MIT/Apache-2.0 — Shomer+ has MIT).
  2. Transparent build pipeline exclusively via GitHub Actions (zero manual local binary uploads!).
  3. Clear `SECURITY.md`, Code of Conduct, and public release policy (`docs/CODE-SIGNING-POLICY.md`).
  4. Approver review step in SignPath before signing release artifacts.
- **Result:** `ShomerSetup.exe` and `Shomer.exe` are authentically signed by **SignPath Foundation**, dramatically reducing/eliminating SmartScreen warnings at **`$0`**.

### Official Windows Package Manager (`winget`)
- Submitting a YAML manifest to `microsoft/winget-pkgs` is **100% free** and allows any user to install Shomer+ via `winget install ShomerPlus.Shomer` with SHA-256 verification managed by Microsoft.

---

## 2. Android: `$0` Trusted Distribution Without Paying Google Play

### Why Direct Chrome APK Sideloading Triggers Play Protect
Google Play Protect evaluates **two independent signals**:
1. **Sensitive Permissions (Hard Block — Enhanced Fraud Protection on Android 14–16):** Direct browser-downloaded APKs declaring `BIND_ACCESSIBILITY_SERVICE`, `READ_SMS`, or `RECEIVE_SMS` are hard-blocked.
   - **Already solved in Shomer+:** Split into signed `shomer-standard.apk` (`HAS_CHANNEL_GUARD=false`, zero Accessibility) and `shomer-release.apk` (`HAS_CHANNEL_GUARD=true` for Device Owner QR/ADB).
2. **Developer Certificate Reputation (Soft Warning — "Unrecognized Developer"):** Any brand-new self-signed keystore unknown to Google's servers triggers *"Play Protect doesn't recognize this app's developer"* until cleared.

### The `$0` Industry Playbook (Used by RethinkDNS, NetGuard, AdAway, NewPipe)

| Channel | Cost | Trust & UX Benefit | Prerequisites |
|---|---|---|---|
| **1. Google Play Protect Developer Appeal** | **`$0`** | Clears our release signing certificate (`org.shomer.protection`) in Google's backend so direct downloads stop showing "Unrecognized developer". | Signed release APK (`shomer-standard.apk`), public GitHub repo URL, clear privacy/permission explanation at `https://support.google.com/googleplay/android-developer/contact/protectappeals`. |
| **2. IzzyOnDroid Repo** (`apt.izzysoft.de/fdroid`) | **`$0`** | Fast onboarding (days, not months); trusted F-Droid-compatible repository hosting reproducible GitHub Release APKs with automated VirusTotal + Exodus Privacy scans (0 trackers!). | Fastlane metadata (`fastlane/metadata/android/en-US/` + `he-IL/`), reproducible signed APK in GitHub Releases, zero proprietary blobs. |
| **3. Official F-Droid (`fdroiddata`)** | **`$0`** | Gold standard of open-source Android trust. F-Droid compiles Shomer+ independently from our Git tag and signs/verifies reproducibly. Installs via F-Droid bypass Chrome sideload friction. | 100% FOSS Gradle dependencies (Shomer+ only uses AndroidX Core/AppCompat — already 100% FOSS!), reproducible build metadata MR to `gitlab.com/fdroid/fdroiddata`. |
| **4. Obtainium** | **`$0`** | Auto-updates directly from `Shomer-Plus/shomer` GitHub Releases with zero middleman. | One-click `obtainium://` badge in README & `/guide`. |
| **5. Google Play Store** *(Optional future upgrade)* | `$25` one-time | Zero warnings on 100% of Android phones globally; 1-tap Play Store install for `shomer-standard`. | Google Play Console developer account (`$25` one-time) + VpnService policy declaration (explicitly permitted by Google Play for Parental Control & Content Filtering apps!). |

---

## 3. Immediate Action Checklist (Tracked in Issue `#60`)
1. Add `fastlane/metadata/android/en-US/` and `he-IL/` (title, short description, full description, icon) to the repo — required by both **IzzyOnDroid** and **F-Droid**.
2. Add `docs/CODE-SIGNING-POLICY.md` and submit application to **SignPath Foundation** (`$0`) for Windows CI signing.
3. Submit `shomer-standard.apk` (`org.shomer.protection`) to **Google Play Protect Appeals** (`$0`).
4. Open an inclusion issue on **IzzyOnDroid** (`https://gitlab.com/IzzyOnDroid/repo`) and MR on **F-Droid** (`fdroiddata`).
