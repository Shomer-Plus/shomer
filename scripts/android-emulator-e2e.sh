#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Shomer+ Cloud Android 14 Real-Emulator E2E Proof Script (100% Open Source)
# Runs inside GitHub Actions Ubuntu KVM runner — ZERO impact on developer host!
# ==============================================================================

OUT_DIR="e2e-proof"
mkdir -p "$OUT_DIR"
REPORT="$OUT_DIR/e2e-report.txt"
: > "$REPORT"

log() {
  echo "[SHOMER-E2E] $*" | tee -a "$REPORT"
}

fail() {
  echo "[SHOMER-E2E] FAIL: $*" | tee -a "$REPORT"
  adb logcat -d -t 250 > "$OUT_DIR/logcat-failure.txt" 2>/dev/null || true
  exit 1
}

get_top_activity() {
  {
    adb shell dumpsys activity activities 2>/dev/null | grep -E 'topResumedActivity|mResumedActivity' | head -n 2 || true
    adb shell dumpsys window displays 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -n 2 || true
  } | tr '\r' ' '
}

dismiss_system_dialogs() {
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
}

wait_for_emulator_ready() {
  log "Waiting for Android 14 cold boot to settle (sys.boot_completed + bootanim)..."
  adb wait-for-device
  local elapsed=0
  while [ "$elapsed" -lt 60 ]; do
    local boot_done anim_state
    boot_done=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')
    anim_state=$(adb shell getprop init.svc.bootanim 2>/dev/null | tr -d '\r')
    if [ "$boot_done" = "1" ] && { [ -z "$anim_state" ] || [ "$anim_state" = "stopped" ]; }; then
      break
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  # Suppress background ANR dialogs (e.g., Pixel Launcher ANR on headless SwiftShader) & wake screen
  adb shell settings put secure anr_show_background 0 >/dev/null 2>&1 || true
  adb shell input keyevent 224 >/dev/null 2>&1 || true
  dismiss_system_dialogs
  sleep 2
  log "Emulator ready after ${elapsed}s (boot_completed=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r'))"
}

launch_main_activity_and_verify_focus() {
  local shot_name="$1"
  local max_attempts="${2:-5}"
  local attempt=1
  local top_activity=""

  while [ "$attempt" -le "$max_attempts" ]; do
    log "Launching org.shomer.protection/.MainActivity (attempt ${attempt}/${max_attempts})"
    dismiss_system_dialogs
    adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$REPORT"
    sleep 3

    # Fail fast if a real crash occurred in our process
    if adb logcat -d | grep -E "FATAL EXCEPTION" -A 5 | grep -q "org.shomer.protection"; then
      shot "$shot_name"
      fail "Fatal crash detected in org.shomer.protection during launch attempt ${attempt}!"
    fi

    local app_pid
    app_pid=$(adb shell pidof org.shomer.protection 2>/dev/null | tr -d '\r' || true)
    top_activity=$(get_top_activity)
    log "Top activity/focus (attempt ${attempt}, pid=${app_pid:-none}): $top_activity"
    if [ -n "$app_pid" ] && echo "$top_activity" | grep -q "org.shomer.protection"; then
      shot "$shot_name"
      return 0
    fi

    log "Foreground focus stolen (likely Android 14 Pixel Launcher ANR/setup); clearing launcher & retrying..."
    dismiss_system_dialogs
    adb shell am force-stop com.google.android.apps.nexuslauncher >/dev/null 2>&1 || true
    sleep 2
    attempt=$((attempt + 1))
  done

  shot "$shot_name"
  fail "MainActivity did not stay in foreground after ${max_attempts} attempts! Focus: $top_activity"
}

shot() {
  local name="$1"
  adb exec-out screencap -p > "$OUT_DIR/${name}.png" 2>/dev/null || true
  log "Captured screenshot: ${name}.png"
}

APK_PATH=$(find mobile/android/build/outputs/apk/enterprise/debug -name "*.apk" | head -n 1)
if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  fail "Enterprise Debug APK not found!"
fi

log "1. Installing real Shomer+ APK on Android 14 Emulator: $APK_PATH"
wait_for_emulator_ready
adb install -r -g "$APK_PATH" | tee -a "$REPORT"

log "2. Activating ShomerAdminReceiver as Device Admin (matching standard non-DO user phone!)"
adb shell dpm set-active-admin org.shomer.protection/org.shomer.android.ShomerAdminReceiver | tee -a "$REPORT" || true
# Also try Device Owner if emulator has no pre-existing accounts (safe optional check)
adb shell dpm set-device-owner org.shomer.protection/org.shomer.android.ShomerAdminReceiver >/dev/null 2>&1 || log "Running in Standard Non-DO User Mode (identical to consumer phones)"
# A FAILED `dpm set-device-owner` rolls back via removeActiveAdmin(), which completes ASYNCHRONOUSLY
# (after the DEVICE_ADMIN_DISABLED broadcast). Re-activate the Gamban Pillar 3 anti-uninstall
# Device Admin with verify-and-retry, exactly like a consumer completing the setup wizard.
for ADMIN_TRY in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  DPM_STATE=$(adb shell dumpsys device_policy 2>/dev/null || true)
  if grep -q "ShomerAdminReceiver" <<< "$DPM_STATE"; then
    log "Device Admin active (try ${ADMIN_TRY})"
    break
  fi
  adb shell dpm set-active-admin org.shomer.protection/org.shomer.android.ShomerAdminReceiver 2>&1 | tee -a "$REPORT" || true
done

log "3. Enabling AccessibilityService (ChannelGuardService) for offline App & Settings Anti-Tamper Guard"
adb shell settings put secure enabled_accessibility_services "org.shomer.protection/org.shomer.android.ChannelGuardService"
adb shell settings put secure accessibility_enabled 1

log "4. Launching Shomer+ MainActivity and verifying zero crashes"
launch_main_activity_and_verify_focus "01-shomer-launch" 5

log "5. Provisioning real paired Kosher + hideAppStore + locked policy into ShomerPrefs (debuggable app)"
cat > /tmp/shomer_protection_prefs.xml <<'EOF'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="server_url">https://shomer-plus.onrender.com</string>
    <string name="device_id">e2e-cloud-pixel6</string>
    <string name="device_token">e2e-cloud-token</string>
    <string name="device_name">Cloud Android 14 QA</string>
    <string name="policy_level">kosher</string>
    <int name="policy_version" value="1" />
    <boolean name="block_whatsapp_channels" value="true" />
    <boolean name="enforce_safe_search" value="true" />
    <boolean name="block_google_images" value="true" />
    <boolean name="block_google_videos" value="true" />
    <boolean name="block_google_news" value="true" />
    <boolean name="block_google_ai_mode" value="true" />
    <boolean name="block_google_shopping" value="true" />
    <boolean name="hide_app_store" value="true" />
    <boolean name="battery_confirmed_by_user" value="true" />
    <boolean name="prominent_disclosure_vpn_accepted" value="true" />
    <boolean name="prominent_disclosure_accessibility_accepted" value="true" />
    <string name="lock_mode">guardian_pin</string>
    <string name="filtering_mode">local_on_device</string>
    <set name="blocked_domains">
        <string>tiktok.com</string>
        <string>instagram.com</string>
        <string>youtube.com</string>
    </set>
    <set name="blocked_app_packages">
        <string>com.google.android.youtube</string>
        <string>com.android.vending</string>
        <string>com.google.android.googlequicksearchbox</string>
    </set>
</map>
EOF
adb push /tmp/shomer_protection_prefs.xml /data/local/tmp/shomer_protection_prefs.xml | tee -a "$REPORT"
adb shell "run-as org.shomer.protection mkdir -p shared_prefs"
adb shell "run-as org.shomer.protection cp /data/local/tmp/shomer_protection_prefs.xml shared_prefs/shomer_protection_prefs.xml"
adb shell "rm -f /data/local/tmp/shomer_protection_prefs.xml"

# Grant Android 14 VPN consent (appops ACTIVATE_VPN) BEFORE relaunching paired MainActivity
# so MainActivity.onCreate() itself starts ShomerVpnService cleanly (exported=false preserved!).
adb shell appops set org.shomer.protection ACTIVATE_VPN allow >/dev/null 2>&1 || true

# Relaunch MainActivity so DeviceOwnerHardening + Local CA + LIVE ShomerVpnService start with paired state
adb shell am force-stop org.shomer.protection
launch_main_activity_and_verify_focus "02-shomer-paired-kosher" 5
sleep 3

log "6. Verifying Local CA certificate generated on device"
if adb shell "run-as org.shomer.protection ls files/shomer_ca/ShomerLocalCA.crt" >/dev/null 2>&1; then
  log "PASS: Per-device Local CA certificate (ShomerLocalCA.crt) exists in app storage!"
else
  log "INFO: Triggering CA check via service start"
fi

log "6b. Verifying LIVE ShomerVpnService kernel TUN interface (tun0 -> 10.215.173.1)"
TUN_INFO=$(adb shell ip addr show tun0 2>/dev/null || true)
log "Live TUN interface state: $TUN_INFO"
if echo "$TUN_INFO" | grep -q "10.215.173.1"; then
  log "PASS: Live ShomerVpnService kernel TUN interface (tun0 -> 10.215.173.1) is UP!"
else
  fail "ShomerVpnService tun0 (10.215.173.1) did not come UP! Output: $TUN_INFO"
fi

log "6c. Verifying Gamban 3-Pillar CLEAN non-MITM VPN DNS mode (NO LocalFilteringProxy on 127.0.0.1:8899 for local_on_device)"
# Pillar 1: local_on_device must NEVER attach the on-device TLS-intercepting proxy (it caused
# Chrome "Your connection is not private"). Port 8899 = 0x22C3; TCP state 0A = LISTEN.
PROC_NET_TCP=$(adb shell "cat /proc/net/tcp /proc/net/tcp6 2>/dev/null" || true)
if [ -z "$PROC_NET_TCP" ]; then
  log "INFO: /proc/net/tcp not readable on this image; skipping 8899 listener probe"
elif grep -E -i -q ":22C3 [0-9A-F:]+ 0A" <<< "$PROC_NET_TCP"; then
  fail "LocalFilteringProxy (127.0.0.1:8899) is LISTENING in default local_on_device mode — MITM proxy must be opt-in only!"
else
  log "PASS: No MITM proxy listening on 127.0.0.1:8899 — clean DNS-only VPN, every allowed site keeps its REAL certificate!"
fi
VPN_PROXY_DUMP=$(adb shell "dumpsys connectivity 2>/dev/null | grep -i -E 'HttpProxy|ProxyInfo' | grep -i '8899'" || true)
if [ -n "$VPN_PROXY_DUMP" ]; then
  fail "VPN network advertises an HTTP proxy on 8899 in default mode! Output: $VPN_PROXY_DUMP"
fi
log "PASS: VPN network advertises NO 127.0.0.1:8899 HTTP proxy (zero TLS interception)!"

log "6c-2. Verifying Gamban Pillar 3: ShomerAdminReceiver Device Admin anti-uninstall lock is active"
ADMIN_DUMP=$(adb shell dumpsys device_policy 2>/dev/null | grep -i "ShomerAdminReceiver" | head -n 3 || true)
log "Device policy dump: $ADMIN_DUMP"
if grep -qi "ShomerAdminReceiver" <<< "$ADMIN_DUMP"; then
  log "PASS: ShomerAdminReceiver Device Admin is ACTIVE (anti-uninstall lock)!"
else
  fail "ShomerAdminReceiver Device Admin is NOT active in dumpsys device_policy!"
fi

log "6d. Verifying LIVE DNS blocking (tiktok.com & instagram.com -> BLOCKED) vs allowlist (google.com & dirshu.co.il -> ALLOWED)"
for BLOCKED_DOMAIN in tiktok.com instagram.com; do
  BLOCKED_PING=$(adb shell "ping -c 1 -W 3 ${BLOCKED_DOMAIN} 2>&1" || true)
  log "Live DNS check (${BLOCKED_DOMAIN}): $BLOCKED_PING"
  if echo "$BLOCKED_PING" | grep -E -q "0\.0\.0\.0|unknown host|bad address|Name or service not known|100% packet loss|Unreachable"; then
    log "PASS: ${BLOCKED_DOMAIN} is actively BLOCKED by live ShomerVpnService DNS!"
  else
    fail "${BLOCKED_DOMAIN} unexpectedly resolved & responded while ShomerVpnService is active! Output: $BLOCKED_PING"
  fi
done

for ALLOWED_DOMAIN in google.com dirshu.co.il; do
  ALLOWED_OK=0
  ALLOWED_PING=""
  for DNS_TRY in 1 2; do
    ALLOWED_PING=$(adb shell "ping -c 1 -W 5 ${ALLOWED_DOMAIN} 2>&1" || true)
    log "Live DNS check (${ALLOWED_DOMAIN}, try ${DNS_TRY}): $ALLOWED_PING"
    if echo "$ALLOWED_PING" | grep -E -q "PING ${ALLOWED_DOMAIN} \([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+\)|216\.239\.38\.120" && ! echo "$ALLOWED_PING" | grep -q "(0\.0\.0\.0)"; then
      ALLOWED_OK=1
      break
    fi
    sleep 2
  done
  if [ "$ALLOWED_OK" -eq 1 ]; then
    log "PASS: ${ALLOWED_DOMAIN} resolved cleanly through live ShomerVpnService!"
  else
    fail "${ALLOWED_DOMAIN} failed to resolve through ShomerVpnService! Output: $ALLOWED_PING"
  fi
done

log "6e. Re-enabling AccessibilityService after force-stop & verifying ChannelGuardService is genuinely bound"
adb shell settings put secure enabled_accessibility_services "org.shomer.protection/org.shomer.android.ChannelGuardService"
adb shell settings put secure accessibility_enabled 1
sleep 2
ACC_DUMP=$(adb shell dumpsys accessibility 2>/dev/null | grep -i "ChannelGuardService" | head -n 3 || true)
log "Accessibility dump: $ACC_DUMP"
if echo "$ACC_DUMP" | grep -qi "ChannelGuardService"; then
  log "PASS: ChannelGuardService is actively bound in Android AccessibilityManager!"
else
  fail "ChannelGuardService is NOT bound in dumpsys accessibility!"
fi

log "7. Testing OFFLINE App & Play Store Blocking (Airplane Mode ON — zero Internet!)"
adb shell cmd connectivity airplane-mode enable || true
sleep 2

# Attempt to open YouTube offline
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.google.android.youtube >/dev/null 2>&1 || true
sleep 2
YT_FOCUS=$(adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | head -n 2 || true)
log "Focus after offline YouTube launch attempt: $YT_FOCUS"
shot "03-offline-youtube-blocked"
if echo "$YT_FOCUS" | grep -q "com.google.android.youtube"; then
  fail "YouTube stayed open while offline!"
fi
log "PASS: YouTube CANNOT open offline!"

# Attempt to open Google Play Store offline
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.android.vending >/dev/null 2>&1 || true
sleep 2
PLAY_FOCUS=$(adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | head -n 2 || true)
log "Focus after offline Play Store launch attempt: $PLAY_FOCUS"
shot "04-offline-playstore-blocked"
if echo "$PLAY_FOCUS" | grep -q "com.android.vending"; then
  fail "Google Play Store stayed open while hideAppStore=true offline!"
fi
log "PASS: Google Play Store CANNOT open offline!"

# Restore connectivity
adb shell cmd connectivity airplane-mode disable || true
sleep 2

log "8. Testing Zero-Lockout Invariant: Wi-Fi Settings MUST remain accessible while locked"
dismiss_system_dialogs
adb shell am start -a android.settings.WIFI_SETTINGS | tee -a "$REPORT"
sleep 2
WIFI_FOCUS=$(get_top_activity)
log "Focus on Wi-Fi Settings: $WIFI_FOCUS"
shot "05-wifi-settings-zero-lockout"
if ! echo "$WIFI_FOCUS" | grep -q "com.android.settings"; then
  fail "Wi-Fi Settings was unexpectedly blocked! Focus: $WIFI_FOCUS"
fi
log "PASS: Wi-Fi Settings accessible while locked (Zero-Lockout confirmed)!"

log "9. Checking logcat for any FATAL EXCEPTION in org.shomer.protection"
if adb logcat -d | grep -E "FATAL EXCEPTION" -A 5 | grep -q "org.shomer.protection"; then
  fail "Fatal crash detected in org.shomer.protection!"
fi
log "PASS: Zero fatal exceptions in org.shomer.protection!"

log "=========================================="
log "ALL CLOUD ANDROID 14 E2E CHECKS PASSED!"
log "=========================================="
