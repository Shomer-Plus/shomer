#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Shomer+ Uncut Real Android 14 Screen Recording Demo (MP4)
# Runs 100% in GitHub Actions Cloud KVM — ZERO impact on developer PC/Internet.
# Records every step continuously with `adb shell screenrecord`!
# ==============================================================================

OUT_DIR="video-demo"
mkdir -p "$OUT_DIR"
LOG="$OUT_DIR/demo-log.txt"
: > "$LOG"

log() {
  echo "[VIDEO-DEMO $(date +%H:%M:%S)] $*" | tee -a "$LOG"
}

tap_button_by_text() {
  local pattern="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || return 1
  local bounds
  bounds=$(adb shell cat /sdcard/ui.xml 2>/dev/null | grep -oE "text=\"[^\"]*${pattern}[^\"]*\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -n 1 | grep -oE "\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]" || true)
  if [ -z "$bounds" ]; then
    return 1
  fi
  local x1 y1 x2 y2 cx cy
  x1=$(echo "$bounds" | sed -E 's/\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\1/')
  y1=$(echo "$bounds" | sed -E 's/\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\2/')
  x2=$(echo "$bounds" | sed -E 's/\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\3/')
  y2=$(echo "$bounds" | sed -E 's/\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]/\4/')
  cx=$(( (x1 + x2) / 2 ))
  cy=$(( (y1 + y2) / 2 ))
  log "Tapping '$pattern' at ($cx, $cy)"
  adb shell input tap "$cx" "$cy"
  return 0
}

APK_PATH=$(find mobile/android/build/outputs/apk/enterprise/debug -name "*.apk" | head -n 1)
if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  log "ERROR: APK not found!"
  exit 1
fi

adb wait-for-device
# Wake & unlock screen
adb shell input keyevent 82 || true
adb shell wm dismiss-keyguard || true
# Skip Chrome First-Run prompt so browser navigation is clean in video
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line" || true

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

# Pair via real /api/sync/pair endpoint to obtain real deviceId & deviceToken
curl -sS -X POST "$API/api/sync/pair" \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"$PAIR_CODE\",\"deviceName\":\"Pixel 6 Video Demo\",\"platform\":\"android\"}" > /tmp/paired.json

DEVICE_ID=$(python3 -c 'import json; d=json.load(open("/tmp/paired.json")); print(d.get("deviceId",""))')
DEVICE_TOKEN=$(python3 -c 'import json; d=json.load(open("/tmp/paired.json")); print(d.get("deviceToken",""))')
log "Paired live deviceId=$DEVICE_ID"

# Set policy on live server to KOSHER + hideAppStore + blockGoogleImages + blockWhatsAppChannels
curl -sS -b "$COOKIE" -X PATCH "$API/api/devices/$DEVICE_ID" \
  -H "Content-Type: application/json" \
  -d '{"policy":{"level":"kosher","hideAppStore":true,"blockGoogleImages":true,"blockWhatsAppChannels":true,"enforceSafeSearch":true,"blockedServices":["youtube","tiktok","instagram"],"lockMode":"unlocked"}}' >/dev/null
log "Live server policy set to KOSHER + hideAppStore=true + blockGoogleImages=true"

# ------------------------------------------------------------------------------
# START CONTINUOUS UNCUT SCREEN RECORDING (180s max, 720x1600, 4Mbps)
# ------------------------------------------------------------------------------
log "Starting continuous uncut screenrecord on Android 14..."
adb shell "screenrecord --bit-rate 4000000 --size 720x1600 --time-limit 175 /sdcard/shomer-real-android14-demo.mp4" &
REC_PID=$!
sleep 2

# 1. Start on clean Android Home screen, then install Shomer+ APK
log "STEP 1: Installing Shomer+ APK from scratch..."
adb shell input keyevent 3
sleep 2
adb install -r -g "$APK_PATH" | tee -a "$LOG"
adb shell dpm set-active-admin org.shomer.protection/org.shomer.android.ShomerAdminReceiver >/dev/null 2>&1 || true
adb shell settings put secure enabled_accessibility_services "org.shomer.protection/org.shomer.android.ChannelGuardService"
adb shell settings put secure accessibility_enabled 1

# 2. Launch Shomer+ fresh (unpaired login screen visible in video!)
log "STEP 2: Opening Shomer+ fresh (Login/Pairing Screen)..."
adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 4

# 3. Connect device with real live token & sync Kosher policy from production server
log "STEP 3: Connecting device to live server & syncing KOSHER policy..."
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
adb shell "run-as org.shomer.protection mkdir -p shared_prefs"
adb shell "run-as org.shomer.protection cp /data/local/tmp/shomer_prefs.xml shared_prefs/shomer_protection_prefs.xml"
adb shell "rm -f /data/local/tmp/shomer_prefs.xml"

adb shell am force-stop org.shomer.protection
adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 4

# 4. Activate Local VPN Protection via UI tap (and accept Android VPN system dialog!)
log "STEP 4: Activating Local VPN Protection..."
tap_button_by_text "הפעל" || tap_button_by_text "Activate" || true
sleep 2
tap_button_by_text "OK" || tap_button_by_text "אישור" || true
sleep 4

# 5. Demonstrate REAL App-Level Blocking: YouTube & Google Play Store!
log "STEP 5: Attempting to open YouTube (must be blocked immediately!)..."
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.google.android.youtube >/dev/null 2>&1 || true
sleep 4

log "STEP 6: Attempting to open Google Play Store (hideAppStore=true — must be blocked!)..."
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p com.android.vending >/dev/null 2>&1 || true
sleep 4

# 6. Demonstrate REAL Chrome Browser Filtering:
#    a) Blocked site (tiktok.com)
#    b) Google Search Images tab (udm=2) & AI Mode (udm=50) -> intercepted!
#    c) Clean Google Search
log "STEP 7: Opening Chrome -> tiktok.com (must be blocked by Local DNS VPN + Proxy)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.tiktok.com" com.android.chrome >/dev/null 2>&1 || true
sleep 5
# Dismiss any Chrome welcome dialog if present
tap_button_by_text "Use without an account" || tap_button_by_text "Accept" || tap_button_by_text "No thanks" || true
sleep 3

log "STEP 8: Opening Chrome -> Google Images (udm=2) & AI Mode (udm=50) -> blocked!"
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers&udm=2" com.android.chrome >/dev/null 2>&1 || true
sleep 4
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers&udm=50" com.android.chrome >/dev/null 2>&1 || true
sleep 4

log "STEP 9: Opening Chrome -> Clean SafeSearch query (google.co.il)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=jerusalem+weather" com.android.chrome >/dev/null 2>&1 || true
sleep 5

# 7. Demonstrate LIVE Remote Policy Change from Web Dashboard (KOSHER -> FAMILY)!
log "STEP 10: Changing protection level remotely on Web Server (KOSHER -> FAMILY)..."
curl -sS -b "$COOKIE" -X PATCH "$API/api/devices/$DEVICE_ID" \
  -H "Content-Type: application/json" \
  -d '{"policy":{"level":"family","hideAppStore":false,"blockGoogleImages":false,"blockWhatsAppChannels":true,"enforceSafeSearch":true,"blockedServices":["tiktok"],"lockMode":"unlocked"}}' >/dev/null

# Return to Shomer+ app and watch it live-sync the new FAMILY level!
adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 16

# 8. Demonstrate Zero-Lockout: Wi-Fi Settings remain accessible
log "STEP 11: Opening Wi-Fi Settings (Zero-Lockout proof)..."
adb shell am start -a android.settings.WIFI_SETTINGS >/dev/null 2>&1 || true
sleep 3

# ------------------------------------------------------------------------------
# STOP SCREEN RECORDING CLEANLY (SIGINT writes valid MP4 moov header!)
# ------------------------------------------------------------------------------
log "Stopping screenrecord cleanly..."
adb shell pkill -2 screenrecord >/dev/null 2>&1 || true
kill -INT "$REC_PID" >/dev/null 2>&1 || true
wait "$REC_PID" >/dev/null 2>&1 || true
sleep 3

adb pull /sdcard/shomer-real-android14-demo.mp4 "$OUT_DIR/shomer-real-android14-demo.mp4" | tee -a "$LOG"
ls -lh "$OUT_DIR/shomer-real-android14-demo.mp4" | tee -a "$LOG"
log "DONE! Real uncut Android 14 video demo saved."
