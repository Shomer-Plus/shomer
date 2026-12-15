# `$0` Trusted Distribution Submission Kit (Issue #60)

All repository prerequisites for `$0` trusted open-source distribution are now in place (`fastlane/metadata/android/`, `docs/CODE-SIGNING-POLICY.md`, MIT `LICENSE`, `SECURITY.md`, CI-only signed builds).

## 1. Google Play Protect Developer Appeal (`$0`)
- **URL:** https://support.google.com/googleplay/android-developer/contact/protectappeals
- **Package Name:** `org.shomer.protection`
- **APK Asset:** https://github.com/Shomer-Plus/shomer/releases/latest/download/shomer-standard.apk
- **Repository:** https://github.com/Shomer-Plus/shomer
- **Justification:** Open-source MIT parental control & family DNS content filter (`VpnService` local DNS-only split tunnel; zero Accessibility permission in `shomer-standard.apk`; zero data collection).

## 2. IzzyOnDroid Inclusion (`$0`)
- **URL:** https://gitlab.com/IzzyOnDroid/repo/-/issues/new
- **Source Repo:** `https://github.com/Shomer-Plus/shomer`
- **APK Pattern:** `shomer-standard.apk` from GitHub Releases
- **Fastlane Metadata:** `fastlane/metadata/android/` (English + Hebrew)

## 3. F-Droid Official Submission (`$0`)
- **URL:** https://gitlab.com/fdroid/fdroiddata
- **Gradle Flavor:** `standard` (`assembleStandardRelease`)
- **Dependencies:** 100% FOSS (`androidx.core:core-ktx`, `androidx.appcompat:appcompat`)

## 4. SignPath Foundation — `$0` Windows Code Signing
- **URL:** https://signpath.org/apply
- **Policy Document:** `https://github.com/Shomer-Plus/shomer/blob/main/docs/CODE-SIGNING-POLICY.md`
- **CI Workflow:** `.github/workflows/build-windows.yml`
