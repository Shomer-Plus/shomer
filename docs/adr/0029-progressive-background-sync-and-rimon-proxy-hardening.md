# ADR-0029: 15-Minute Progressive Background Sync, Clean Modal-Only Feedback, and Rimon-Level Android Proxy Hardening

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue:** #148

## Context
Real-device testing and frame-by-frame Android 14 walkthrough verification exposed three high-impact gaps compared to commercial enterprise filters (e.g., Internet Rimon):
1. **Visual Polish:** A thin green-bordered `statusBanner` still appeared at the top of the Android login/pairing screen (`"מתחבר לשרת שומר+..."`), clashing with the clean centered modal design (`ShomerStatusModal` / `InAppUpdateModal`).
2. **Unattended Sync & Progressive Updates:** While `ShomerVpnService` polls policy while the VPN foreground service is active, there was no `WorkManager` 15-minute fallback when OEM battery managers stop the process or when VPN is paused, and app-update checks only ran inside `MainActivity.onResume()` — meaning users who never open the app never receive progressive update notifications.
3. **Local HTTPS Filtering Proxy & App Guard Hardening:**
   - A pinned native app failing TLS on `www.google.com` could insert `www.google.com` into `autoBypassHosts`, disabling Chrome content filtering for the rest of the session.
   - `LocalFilteringProxy` dropped `Set-Cookie` headers and did not forward `POST`/`PUT` request bodies on MITM'd sites.
   - `LocalCaManager` generated a brand-new 2048-bit RSA keypair per hostname and cached SSLContexts unboundedly (latency + OOM risk).
   - `HtmlDomSanitizer` stripped all Google tabs whenever `blockAds` was true and did not block YouTube Shorts (`/shorts/` + reel shelves).
   - `ChannelGuardService` did not mirror `ShomerVpnService`'s `kosher`/`strict` enforcement for Google Video/News/AI tabs, and `AppGuardMatcher` dropped offline app-block protection whenever the server returned any partial custom package list.

## Decision
1. **Modal-Only Feedback (`MainActivity.kt`):** Remove `statusBanner` completely. Show in-flight connection progress inside the primary button (`"מתחבר..."` + disabled state) and display all errors and disconnect confirmations via `ShomerStatusModal.show(...)`.
2. **Dual-Layer 15-Minute Progressive Sync (`ProgressiveSyncWorker.kt` + `ProgressiveSyncScheduler.kt` + `ShomerVpnService.kt`):**
   - Add `androidx.work:work-runtime-ktx:2.10.0`.
   - Schedule a `PeriodicWorkRequest` every **15 minutes** (`NetworkType.CONNECTED`, `ExistingPeriodicWorkPolicy.UPDATE`) on pairing, app launch, and device boot (`ShomerBootReceiver`).
   - Each 15-minute cycle fetches `/api/devices/{id}/policy`, persists changes to `ShomerPrefs`, reloads `ShomerVpnService` (`ACTION_RELOAD_POLICY`), and checks `/api/android/update` via `AppUpdateEvaluator` to notify the user progressively if a new version is available.
   - Mirror the 15-minute progressive update check inside `ShomerVpnService` so active VPN sessions also detect new releases without opening the UI.
3. **Rimon-Level Proxy & App Guard Hardening:**
   - Protect critical filter hosts (`google.com`, `google.co.il`, `bing.com`, `youtube.com`, `duckduckgo.com`) from `autoBypassHosts` poisoning.
   - Forward `POST`/`PUT`/`PATCH` request bodies and preserve `Set-Cookie`, `Cache-Control`, `Vary`, and `Access-Control-*` headers in `LocalFilteringProxy`.
   - Share a single lazily generated 2048-bit leaf keypair across leaf certificates in `LocalCaManager` and bound `leafSslContexts` to 128 entries (LRU eviction).
   - Add YouTube Shorts (`/shorts/` URL + reel shelf DOM stripping) and per-flag Google tab link stripping in `HtmlDomSanitizer`.
   - Keep `OFFLINE_STRICT_AND_KOSHER_PACKAGES` unioned on `kosher`/`strict` in `AppGuardMatcher` and enforce `kosher`/`strict` Google tab rules consistently in `ChannelGuardService`.

## Consequences
- Zero thin green-bordered status banners anywhere in the Android UI.
- Unattended phones automatically sync policy changes and detect new app releases every 15 minutes via `WorkManager` + `ShomerVpnService`.
- Faster (<5ms) TLS leaf cert generation, preserved logins/cookies on filtered sites, zero `google.com` bypass poisoning, YouTube Shorts blocking, and reliable native app blocking (YouTube, Play Store, TikTok, Google App).
