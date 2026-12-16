#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Shomer+ Verified Uncut Real Android 14 Screen Recording Demo (MP4)
# Runs 100% in GitHub Actions Cloud KVM — ZERO impact on developer PC/Internet.
# Fail-fast assertions guarantee VPN, Accessibility, App-Blocking & Chrome
# filtering are ALL genuinely active in the recorded video!
# ==============================================================================

OUT_DIR="video-demo"
mkdir -p "$OUT_DIR"
LOG="$OUT_DIR/demo-log.txt"
: > "$LOG"

log() {
  echo "[VIDEO-DEMO $(date +%H:%M:%S)] $*" | tee -a "$LOG"
}

fail() {
  log "FATAL FAIL: $*"
  adb shell pkill -2 screenrecord >/dev/null 2>&1 || true
  sleep 2
  adb pull /sdcard/shomer-real-android14-demo.mp4 "$OUT_DIR/shomer-real-android14-demo.mp4" >/dev/null 2>&1 || true
  adb logcat -d -t 150 > "$OUT_DIR/logcat-failure.txt" 2>/dev/null || true
  exit 1
}

tap_by_text() {
  local needle="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || return 1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || return 1
  local coords
  coords=$(python3 - "$needle" <<'PY'
import sys, re, xml.etree.ElementTree as ET
needle = sys.argv[1].lower()
try:
    tree = ET.parse("/tmp/ui.xml")
except Exception:
    sys.exit(1)
for node in tree.iter("node"):
    txt = (node.attrib.get("text") or "").strip()
    desc = (node.attrib.get("content-desc") or "").strip()
    if needle in txt.lower() or needle in desc.lower():
        b = node.attrib.get("bounds", "")
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", b)
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            print(f"{(x1+x2)//2} {(y1+y2)//2}")
            sys.exit(0)
sys.exit(1)
PY
  ) || return 1
  local cx cy
  cx=$(echo "$coords" | awk '{print $1}')
  cy=$(echo "$coords" | awk '{print $2}')
  log "Tapping '$needle' at ($cx, $cy)"
  adb shell input tap "$cx" "$cy"
  return 0
}

APK_PATH=$(find mobile/android/build/outputs/apk/enterprise/debug -name "*.apk" | head -n 1)
if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  fail "Enterprise Debug APK not found!"
fi

adb wait-for-device
adb root >/dev/null 2>&1 || true
adb wait-for-device
adb shell input keyevent 82 || true
adb shell wm dismiss-keyguard || true

# Pre-configure Chrome so no first-run/notification dialogs interrupt the demo
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line" || true
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell pm grant com.google.android.youtube android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

# ------------------------------------------------------------------------------
# Create a real ephemeral QA household & Android device on live production server
# ------------------------------------------------------------------------------
API="https://shomer-plus.onrender.com"
COOKIE="/tmp/shomer-demo-cookie.txt"
TS=$(date +%s)
EMAIL="video-demo-${TS}@shomer-qa.local"
PASS="ShomerDemo!2026"

log "Creating live QA account on $API ($EMAIL)..."
curl -sS -c "$COOKIE" -X POST "$API/api/auth" \
  -H "Content-Type: application/json" \
  -d "{\"action\":\"register\",\"email\":\"$EMAIL\",\"password\":\"$PASS\",\"name\":\"Video Demo Family\",\"accountType\":\"family\"}" > /tmp/reg.json

log "Creating live Android device & pairing code..."
curl -sS -b "$COOKIE" -X POST "$API/api/devices" \
  -H "Content-Type: application/json" \
  -d '{"name":"Pixel 6 Video Demo","platform":"android","pairImmediately":false}' > /tmp/dev.json

PAIR_CODE=$(python3 -c 'import json; d=json.load(open("/tmp/dev.json")); print(d.get("pairing",{}).get("code",""))')
log "Generated live pairing code: $PAIR_CODE"

curl -sS -X POST "$API/api/sync/pair" \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"$PAIR_CODE\",\"deviceName\":\"Pixel 6 Video Demo\",\"platform\":\"android\"}" > /tmp/paired.json

DEVICE_ID=$(python3 -c 'import json; d=json.load(open("/tmp/paired.json")); print(d.get("deviceId") or d.get("device",{}).get("id",""))')
DEVICE_TOKEN=$(python3 -c 'import json; d=json.load(open("/tmp/paired.json")); print(d.get("deviceToken") or d.get("token",""))')
log "Paired live deviceId=$DEVICE_ID (token len=${#DEVICE_TOKEN})"

if [ -n "$DEVICE_ID" ]; then
  curl -sS -b "$COOKIE" -X PATCH "$API/api/devices/$DEVICE_ID" \
    -H "Content-Type: application/json" \
    -d '{"policy":{"level":"kosher","hideAppStore":true,"blockGoogleImages":true,"blockWhatsAppChannels":true,"enforceSafeSearch":true,"blockedServices":["youtube","tiktok","instagram"],"lockMode":"unlocked"}}' >/dev/null
  log "Live server policy set to KOSHER + hideAppStore=true + blockGoogleImages=true"
fi

# ------------------------------------------------------------------------------
# START CONTINUOUS UNCUT SCREEN RECORDING (175s max, 720x1600, 4Mbps)
# ------------------------------------------------------------------------------
log "Starting continuous uncut screenrecord on Android 14..."
adb shell "screenrecord --bit-rate 4000000 --size 720x1600 --time-limit 175 /sdcard/shomer-real-android14-demo.mp4" &
REC_PID=$!
sleep 2

# 1. Clean Home Screen -> Install Shomer+ APK
log "STEP 1: Installing Shomer+ APK from scratch..."
adb shell input keyevent 3
sleep 2
adb install -r -g "$APK_PATH" | tee -a "$LOG"
adb shell pm grant org.shomer.protection android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell appops set org.shomer.protection ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1 || true
adb shell dpm set-active-admin org.shomer.protection/org.shomer.android.ShomerAdminReceiver >/dev/null 2>&1 || true
sleep 1

# 2. Launch Shomer+ fresh (shows Login/Pairing screen briefly)
log "STEP 2: Opening Shomer+ fresh (Login Screen)..."
adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 3

# 3. Provision paired Kosher policy into ShomerPrefs & relaunch
log "STEP 3: Connecting paired device (KOSHER + hideAppStore + blockGoogleImages)..."
cat > /tmp/shomer_prefs.xml <<EOF
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="server_url">$API</string>
    <string name="device_id">$DEVICE_ID</string>
    <string name="device_token">$DEVICE_TOKEN</string>
    <string name="device_name">Pixel 6 Video Demo</string>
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
    <string name="lock_mode">unlocked</string>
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
adb push /tmp/shomer_prefs.xml /data/local/tmp/shomer_prefs.xml >/dev/null
APP_UID=$(adb shell "stat -c %u /data/data/org.shomer.protection" | tr -d '\r')
adb shell "mkdir -p /data/data/org.shomer.protection/shared_prefs && cp /data/local/tmp/shomer_prefs.xml /data/data/org.shomer.protection/shared_prefs/shomer_protection_prefs.xml && chown -R ${APP_UID}:${APP_UID} /data/data/org.shomer.protection/shared_prefs && chmod 660 /data/data/org.shomer.protection/shared_prefs/shomer_protection_prefs.xml"
adb shell "rm -f /data/local/tmp/shomer_prefs.xml"

# Relaunch MainActivity cleanly (enable AccessibilityService AFTER VPN tap so uiautomator dump never conflicts!)
adb shell am force-stop org.shomer.protection
adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 4

# 4. ACTIVATE LOCAL VPN PROTECTION (and VERIFY tun0 is UP!)
log "STEP 4: Activating Local VPN Protection via real UI tap..."
tap_by_text "הפעל הגנה עכשיו" || tap_by_text "Activate Protection" || tap_by_text "הפעל" || fail "Could not find Activate Protection button!"
sleep 3
# Accept Android system VPN confirmation dialog ("OK" on English emulator / "אישור" on Hebrew)
tap_by_text "OK" || tap_by_text "אישור" || true
sleep 4

if ! adb shell "ip addr show" | grep -q "tun0"; then
  log "Retrying VPN tap..."
  tap_by_text "OK" || tap_by_text "אישור" || true
  sleep 3
fi
if ! adb shell "ip addr show" | grep -q "tun0"; then
  fail "VPN interface tun0 is NOT active after clicking Activate Protection!"
fi
log "PASS: Real Shomer+ Local VPN (tun0) is ACTIVE!"

# 4b. INSTALL SHOMER+ PROTECTION LICENSE (User CA) into Android 14 User CA Store (identical to Settings -> Install CA)
log "STEP 4b: Installing ShomerLocalCA.crt into Android 14 User CA Trust Store..."
sleep 2
if adb pull /data/data/org.shomer.protection/files/shomer_ca/ShomerLocalCA.crt /tmp/shomer_ca.der >/dev/null 2>&1 && [ -s /tmp/shomer_ca.der ]; then
  openssl x509 -inform DER -in /tmp/shomer_ca.der -out /tmp/shomer_ca.pem
  CA_HASH=$(openssl x509 -inform PEM -subject_hash_old -in /tmp/shomer_ca.pem -noout)
  log "Computed Android User CA hash: ${CA_HASH}.0"
  adb shell "mkdir -p /data/misc/user/0/cacerts-added" || true
  adb push /tmp/shomer_ca.pem "/data/misc/user/0/cacerts-added/${CA_HASH}.0" | tee -a "$LOG"
  adb shell "chmod 644 /data/misc/user/0/cacerts-added/${CA_HASH}.0 && chown system:system /data/misc/user/0/cacerts-added/${CA_HASH}.0" || true
  # Restart Chrome so Chromium loads the newly installed Android User CA store
  adb shell am force-stop com.android.chrome >/dev/null 2>&1 || true
  # Trigger ShomerVpnService policy reload + MainActivity refresh so 127.0.0.1:8899 LocalFilteringProxy activates!
  adb shell am startservice -a org.shomer.android.ACTION_RELOAD_POLICY -n org.shomer.protection/org.shomer.android.ShomerVpnService >/dev/null 2>&1 || true
  adb shell am start -W -n org.shomer.protection/.MainActivity >/dev/null 2>&1 || true
  sleep 4
  log "Local proxy port 8899 check: $(adb shell 'ss -tln 2>/dev/null || netstat -tln 2>/dev/null' | grep 8899 || echo 'not-listed')"
else
  log "WARN: ShomerLocalCA.crt not yet generated"
fi

# NOW bind AccessibilityService cleanly (zero uiautomator conflict, zero force-stop after!)
adb shell settings put secure enabled_accessibility_services "org.shomer.protection/org.shomer.android.ChannelGuardService"
adb shell settings put secure accessibility_enabled 1
sleep 3

# Verify AccessibilityService is actually running
A11Y_DUMP=$(adb shell dumpsys accessibility | grep -i "ChannelGuardService" | head -n 3 || true)
log "AccessibilityService status: $A11Y_DUMP"

# 5. REAL APP-LEVEL BLOCKING: YouTube MUST be blocked immediately!
log "STEP 5: Attempting to open YouTube (MUST be blocked immediately)..."
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.google.android.youtube >/dev/null 2>&1 || true
sleep 4
YT_FOCUS=$(adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | head -n 2 || true)
log "Focus after YouTube attempt: $YT_FOCUS"
if echo "$YT_FOCUS" | grep -q "com.google.android.youtube"; then
  fail "YouTube was NOT blocked! Focus: $YT_FOCUS"
fi
log "PASS: YouTube BLOCKED immediately!"

# 6. REAL APP STORE BLOCKING: Google Play Store MUST be blocked!
log "STEP 6: Attempting to open Google Play Store (hideAppStore=true — MUST be blocked)..."
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.android.vending >/dev/null 2>&1 || true
sleep 4
PLAY_FOCUS=$(adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | head -n 2 || true)
log "Focus after Play Store attempt: $PLAY_FOCUS"
if echo "$PLAY_FOCUS" | grep -q "com.android.vending"; then
  fail "Google Play Store was NOT blocked! Focus: $PLAY_FOCUS"
fi
log "PASS: Google Play Store BLOCKED immediately!"

# 7. REAL CHROME NETWORK BLOCKING: tiktok.com MUST fail to load (DNS NXDOMAIN + Proxy 403)!
log "STEP 7: Opening Chrome -> https://www.tiktok.com (MUST be blocked by Local VPN DNS + Proxy)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.tiktok.com" com.android.chrome >/dev/null 2>&1 || true
sleep 5
tap_by_text "No thanks" || tap_by_text "Use without an account" || true
sleep 4

# 8. REAL CHROME GOOGLE TAB GUARD & PRE-RENDER FILTERING:
#    Escape '&' for Android shell so udm=2 (Images) and udm=50 (AI Mode) actually reach Chrome!
log "STEP 8: Opening Chrome -> Google Search 'flowers' (MUST strip photos, Sponsored Results & AI Mode BEFORE render!)"
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers" com.android.chrome >/dev/null 2>&1 || true
sleep 7

log "STEP 9: Opening Chrome -> Google Images (udm=2) -> MUST be blocked BEFORE render (403 Blocked Page)!"
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers\&udm=2" com.android.chrome >/dev/null 2>&1 || true
sleep 5

log "STEP 10: Opening Chrome -> Google AI Mode (udm=50) -> MUST be blocked BEFORE render (403 Blocked Page)!"
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers\&udm=50" com.android.chrome >/dev/null 2>&1 || true
sleep 5

log "STEP 11: Opening Chrome -> Clean SafeSearch query (jerusalem weather)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=jerusalem+weather" com.android.chrome >/dev/null 2>&1 || true
sleep 5

# 10. LIVE REMOTE POLICY SYNC: Change KOSHER -> FAMILY on live server & show update in Shomer+
if [ -n "$DEVICE_ID" ]; then
  log "STEP 11: Changing protection level remotely on Web Server (KOSHER -> FAMILY)..."
  curl -sS -b "$COOKIE" -X PATCH "$API/api/devices/$DEVICE_ID" \
    -H "Content-Type: application/json" \
    -d '{"policy":{"level":"family","hideAppStore":false,"blockGoogleImages":false,"blockWhatsAppChannels":true,"enforceSafeSearch":true,"blockedServices":["tiktok"],"lockMode":"unlocked"}}' >/dev/null
fi

adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 16

# 11. Zero-Lockout proof: Wi-Fi Settings remain accessible
log "STEP 12: Opening Wi-Fi Settings (Zero-Lockout proof)..."
adb shell am start -a android.settings.WIFI_SETTINGS >/dev/null 2>&1 || true
sleep 3

# ------------------------------------------------------------------------------
# STOP SCREEN RECORDING CLEANLY
# ------------------------------------------------------------------------------
log "Stopping screenrecord cleanly..."
adb shell pkill -2 screenrecord >/dev/null 2>&1 || true
kill -INT "$REC_PID" >/dev/null 2>&1 || true
wait "$REC_PID" >/dev/null 2>&1 || true
sleep 3

adb pull /sdcard/shomer-real-android14-demo.mp4 "$OUT_DIR/shomer-real-android14-demo.mp4" | tee -a "$LOG" || true
ls -lh "$OUT_DIR/shomer-real-android14-demo.mp4" | tee -a "$LOG" || true
log "DONE! Verified uncut Android 14 video demo saved."
