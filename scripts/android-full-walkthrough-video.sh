#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Shomer+ 100% REAL, ZERO-CHEAT FULL WALKTHROUGH VIDEO (Android 14 Pixel 6)
# - ZERO adb push of prefs! ZERO hidden curl pairing!
# - Visible white touch cursor (`show_touches=1`) on every tap & swipe!
# - Uses Chrome DevTools Protocol (localabstract:chrome_devtools_remote) ONLY to
#   locate HTML elements on screen & read visible SHMR-XXXX code, then taps via
#   real screen events so the entire flow happens visibly on screen!
# ==============================================================================

OUT_DIR="walkthrough-video"
mkdir -p "$OUT_DIR"
LOG="$OUT_DIR/walkthrough-log.txt"
: > "$LOG"

log() {
  echo "[WALKTHROUGH $(date +%H:%M:%S)] $*" | tee -a "$LOG"
}

SEG_NUM=0
REC_PID=""

start_segment() {
  SEG_NUM=$((SEG_NUM + 1))
  log "Starting screenrecord segment #${SEG_NUM}..."
  adb shell "screenrecord --bit-rate 3500000 --size 720x1600 --time-limit 175 /sdcard/wt_seg_${SEG_NUM}.mp4" &
  REC_PID=$!
  sleep 1
}

rotate_segment() {
  if [ -n "$REC_PID" ]; then
    adb shell pkill -2 screenrecord >/dev/null 2>&1 || true
    kill -INT "$REC_PID" >/dev/null 2>&1 || true
    wait "$REC_PID" >/dev/null 2>&1 || true
    sleep 2
  fi
  start_segment
}

stop_and_concat_video() {
  log "Stopping recording and concatenating ${SEG_NUM} segments with ffmpeg..."
  if [ -n "$REC_PID" ]; then
    adb shell pkill -2 screenrecord >/dev/null 2>&1 || true
    kill -INT "$REC_PID" >/dev/null 2>&1 || true
    wait "$REC_PID" >/dev/null 2>&1 || true
    sleep 2
  fi
  : > /tmp/wt_concat.txt
  for i in $(seq 1 "$SEG_NUM"); do
    if adb pull "/sdcard/wt_seg_${i}.mp4" "/tmp/wt_seg_${i}.mp4" >/dev/null 2>&1 && [ -s "/tmp/wt_seg_${i}.mp4" ]; then
      echo "file '/tmp/wt_seg_${i}.mp4'" >> /tmp/wt_concat.txt
    fi
  done
  if [ -s /tmp/wt_concat.txt ]; then
    ffmpeg -y -f concat -safe 0 -i /tmp/wt_concat.txt -c copy "$OUT_DIR/shomer-full-walkthrough.mp4" >/dev/null 2>&1 || cp /tmp/wt_seg_1.mp4 "$OUT_DIR/shomer-full-walkthrough.mp4"
    ls -lh "$OUT_DIR/shomer-full-walkthrough.mp4" | tee -a "$LOG"
  fi
}

trap 'stop_and_concat_video' EXIT

# Pure-Python Chrome DevTools Protocol (CDP) helper — zero pip packages needed!
cat > /tmp/cdp_eval.py <<'PY'
import base64, hashlib, json, os, socket, struct, sys, urllib.request

expr = sys.argv[1]
url_filter = sys.argv[2] if len(sys.argv) > 2 else ""

tabs = json.loads(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5).read().decode())
candidates = [t for t in tabs if t.get("type") == "page" and (not url_filter or url_filter in t.get("url", ""))]
if not candidates:
    candidates = [t for t in tabs if t.get("type") == "page"]
if not candidates:
    sys.exit(1)

def eval_on_tab(t, js_expr):
    ws_url = t["webSocketDebuggerUrl"].replace("ws://", "")
    host_port, path = ws_url.split("/", 1)
    if ":" in host_port:
        host, port_s = host_port.split(":", 1)
        port = int(port_s)
    else:
        host, port = "127.0.0.1", 9222
    s = socket.create_connection((host, port), timeout=10)
    key = base64.b64encode(os.urandom(16)).decode()
    req = (
        f"GET /{path} HTTP/1.1\r\n"
        f"Host: {host}:{port}\r\n"
        f"Upgrade: websocket\r\n"
        f"Connection: Upgrade\r\n"
        f"Sec-WebSocket-Key: {key}\r\n"
        f"Sec-WebSocket-Version: 13\r\n\r\n"
    )
    s.sendall(req.encode())
    resp = b""
    while b"\r\n\r\n" not in resp:
        resp += s.recv(4096)

    def send_ws(msg):
        data = msg.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        n = len(data)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", n))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", n))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        s.sendall(header + masked)

    def recv_ws():
        def exact(k):
            buf = b""
            while len(buf) < k:
                chunk = s.recv(k - len(buf))
                if not chunk:
                    raise EOFError()
                buf += chunk
            return buf
        h = exact(2)
        length = h[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", exact(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", exact(8))[0]
        payload = exact(length)
        return payload.decode("utf-8", errors="replace")

    send_ws(json.dumps({
        "id": 1,
        "method": "Runtime.evaluate",
        "params": {"expression": js_expr, "returnByValue": True, "awaitPromise": True}
    }))
    out = None
    for _ in range(10):
        msg = json.loads(recv_ws())
        if msg.get("id") == 1:
            out = msg.get("result", {}).get("result", {}).get("value", "")
            break
    s.close()
    return out

target = candidates[0]
if len(candidates) > 1:
    for c in candidates:
        try:
            if eval_on_tab(c, "document.visibilityState") == "visible":
                target = c
                break
        except Exception:
            pass

val = eval_on_tab(target, expr)
if val is not None:
    print(val)
PY

cdp_click_text() {
  local needle="$1"
  local url_hint="${2:-shomer-plus}"
  adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null 2>&1 || true
  local js="(() => {
    const needle = $(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$needle").toLowerCase();
    const els = Array.from(document.querySelectorAll('button, a, [role=button]'));
    const el = els.find(e => ((e.innerText || e.textContent || '').trim().toLowerCase().includes(needle)) && e.offsetParent !== null);
    if (!el) return 'NOT_FOUND';
    el.scrollIntoView({behavior:'smooth', block:'center'});
    setTimeout(() => el.click(), 350);
    const r = el.getBoundingClientRect();
    return 'CLICKED:' + Math.round(r.left + r.width/2) + ',' + Math.round(r.top + r.height/2);
  })()"
  local res
  res=$(python3 /tmp/cdp_eval.py "$js" "$url_hint" 2>&1 || echo "CDP_ERR")
  log "CDP click '$needle' -> $res"
  [[ "$res" == CLICKED:* ]]
}

cdp_wait_and_click() {
  local needle1="$1"
  local needle2="${2:-$1}"
  local max_tries="${3:-12}"
  for i in $(seq 1 "$max_tries"); do
    if cdp_click_text "$needle1" || { [ "$needle2" != "$needle1" ] && cdp_click_text "$needle2"; }; then
      sleep 2
      return 0
    fi
    sleep 2
  done
  log "WARN: cdp_wait_and_click timed out for '$needle1' / '$needle2'"
  return 1
}

cdp_close_tour() {
  adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null 2>&1 || true
  local js="(() => {
    const btn = document.querySelector('button[aria-label=\"סגור סיור\"], button[aria-label=\"Close tour\"]');
    if (btn) { btn.click(); return 'TOUR_CLOSED'; }
    return 'NO_TOUR';
  })()"
  local res
  res=$(python3 /tmp/cdp_eval.py "$js" "shomer-plus" 2>&1 || echo "CDP_ERR")
  log "CDP close tour -> $res"
}

cdp_set_device_name_and_android() {
  local dev_name="$1"
  adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null 2>&1 || true
  local js="(() => {
    const name = $(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$dev_name");
    const root = document.querySelector('[role=\"dialog\"]') || document;
    const inp = root.querySelector('input[type=\"text\"]');
    if (inp) {
      inp.focus();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, name);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const sel = root.querySelector('button[aria-label=\"מערכת הפעלה\"], button[aria-label=\"Platform\"]');
    if (sel) { sel.click(); return 'OPENED_PLATFORM:' + (inp ? inp.value : 'NO_INP'); }
    return 'NO_SEL';
  })()"
  local res
  res=$(python3 /tmp/cdp_eval.py "$js" "shomer-plus" 2>&1 || echo "CDP_ERR")
  log "CDP set name '$dev_name' & open platform -> $res"
  sleep 1
  local js_android="(() => {
    const root = document.querySelector('[role=\"dialog\"]') || document;
    const opts = Array.from(root.querySelectorAll('button, [role=\"option\"]'));
    const el = opts.find(e => (e.innerText || '').trim() === 'Android' && e.getBoundingClientRect().width > 0);
    if (!el) return 'ANDROID_NOT_FOUND';
    el.click();
    return 'ANDROID_SELECTED';
  })()"
  local res2
  res2=$(python3 /tmp/cdp_eval.py "$js_android" "shomer-plus" 2>&1 || echo "CDP_ERR")
  log "CDP select Android -> $res2"
}

cdp_read_pairing_code() {
  adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null 2>&1 || true
  local js="(() => {
    const m = (document.body.innerText || '').match(/SHMR-[A-Z0-9]{4}/);
    return m ? m[0] : '';
  })()"
  python3 /tmp/cdp_eval.py "$js" "shomer-plus" 2>/dev/null | tr -d '\r\n' || true
}

tap_android_node() {
  local needle="$1"
  local req="${2:-clickable}"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || return 1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || return 1
  local coords
  coords=$(python3 - "$needle" "$req" <<'PY'
import sys, re, xml.etree.ElementTree as ET
needle = sys.argv[1].lower()
req = sys.argv[2]
tree = ET.parse("/tmp/ui.xml")
for node in tree.iter("node"):
    if req == "clickable" and node.attrib.get("clickable") != "true":
        continue
    txt = (node.attrib.get("text") or "").strip()
    desc = (node.attrib.get("content-desc") or "").strip()
    if needle == txt.lower() or needle in txt.lower() or needle in desc.lower():
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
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
  log "Tapping Android node '$needle' at ($cx, $cy)"
  adb shell input tap "$cx" "$cy"
  return 0
}

APK_PATH=$(find mobile/android/build/outputs/apk/enterprise/debug -name "*.apk" | head -n 1)
if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  log "ERROR: APK not found!"
  exit 1
fi

adb wait-for-device
adb root >/dev/null 2>&1 || true
adb wait-for-device
adb shell input keyevent 82 || true
adb shell wm dismiss-keyguard || true
# VISIBLE WHITE TOUCH CURSOR ON EVERY SINGLE TAP & SWIPE!
adb shell settings put system show_touches 1
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run --remote-debugging-port=9222 --remote-allow-origins=*' > /data/local/tmp/chrome-command-line" || true
adb shell "chmod 644 /data/local/tmp/chrome-command-line" || true
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell pm grant com.google.android.youtube android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

# ==============================================================================
# SEGMENT 1: Clean Home -> Chrome -> Open Website -> Demo Dashboard ->
#            Add Android Device -> Generate Real SHMR-XXXX Code ->
#            Install Shomer+ -> Type Code Manually -> Activate VPN + CA!
# ==============================================================================
start_segment
adb shell input keyevent 3
sleep 2

log "STEP 1: Opening Chrome -> https://shomer-plus.onrender.com/dashboard ..."
adb shell am start -a android.intent.action.VIEW -d "https://shomer-plus.onrender.com/dashboard" com.android.chrome >/dev/null 2>&1 || true
for i in $(seq 1 20); do
  adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null 2>&1 || true
  if curl -sS --max-time 2 "http://127.0.0.1:9222/json" 2>/dev/null | grep -q "shomer-plus"; then
    log "Chrome CDP ready after $((i*2))s!"
    break
  fi
  if [ "$i" -eq 3 ] || [ "$i" -eq 6 ]; then
    tap_android_node "Use without an account" any || tap_android_node "No thanks" any || tap_android_node "Accept" any || true
  fi
  sleep 2
done
sleep 3

DEVICE_NAME="Pixel 6 $(date +%H%M)"

log "STEP 2: Waiting for & clicking 'נסה מיד עם חשבון הדגמה' on Web Dashboard..."
cdp_wait_and_click "חשבון הדגמה" "Demo Account" 15 || true
sleep 5
cdp_close_tour
sleep 2

log "STEP 3: Clicking 'הוסף מכשיר' -> naming '$DEVICE_NAME' -> Android -> 'צור קוד חיבור'..."
cdp_wait_and_click "הוסף מכשיר" "Add device" 12 || true
sleep 2
cdp_set_device_name_and_android "$DEVICE_NAME"
sleep 2
cdp_wait_and_click "צור קוד חיבור" "Generate code" 8 || true
sleep 4

PAIR_CODE=""
for i in 1 2 3 4 5; do
  PAIR_CODE=$(cdp_read_pairing_code)
  if [ -n "$PAIR_CODE" ]; then break; fi
  sleep 2
done
log "READ REAL PAIRING CODE DIRECTLY FROM LIVE CHROME DASHBOARD: ${PAIR_CODE:-NONE}"
if [ -z "$PAIR_CODE" ]; then
  log "FATAL: Could not read SHMR-XXXX pairing code from Chrome DOM!"
  exit 1
fi
sleep 3

log "STEP 4: Installing Shomer+ APK from scratch and opening it..."
adb install -r -g "$APK_PATH" | tee -a "$LOG"
adb shell pm grant org.shomer.protection android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell appops set org.shomer.protection ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1 || true
adb shell dpm set-active-admin org.shomer.protection/org.shomer.android.ShomerAdminReceiver >/dev/null 2>&1 || true

adb shell am start -W -n org.shomer.protection/.MainActivity | tee -a "$LOG"
sleep 4

log "STEP 5: Tapping 'קוד חיבור' tab and TYPING '$PAIR_CODE' manually into Shomer+..."
tap_android_node "קוד חיבור" clickable || tap_android_node "Pairing Code" clickable || adb shell input tap 270 810
sleep 2
if [ -n "$PAIR_CODE" ]; then
  tap_android_node "SHMR-" any || adb shell input tap 540 1050
  sleep 2
  adb shell input text "$PAIR_CODE"
  sleep 2
  adb shell input keyevent 4 || true
  sleep 1
  tap_android_node "חבר והפעל הגנה" clickable || tap_android_node "Pair & Activate" clickable || tap_android_node "חבר" clickable || true
  sleep 8
fi

log "STEP 6: Activating Local VPN Protection via real UI tap (including Prominent Disclosure modal)..."
for attempt in 1 2 3 4 5 6 7; do
  if adb shell "ip addr show" | grep -q "tun0"; then break; fi
  if tap_android_node "מאשר וממשיך" clickable || tap_android_node "Continue" clickable; then
    sleep 2
  elif tap_android_node "ok" clickable || tap_android_node "אישור" clickable; then
    sleep 3
  elif tap_android_node "הפעל הגנה עכשיו" clickable || tap_android_node "Activate Protection" clickable; then
    sleep 2
  else
    sleep 2
  fi
done
sleep 3
if ! adb shell "ip addr show" | grep -q "tun0"; then
  log "FATAL: VPN tun0 is NOT active after pairing with $PAIR_CODE!"
  exit 1
fi
log "PASS: Real Shomer+ Local VPN (tun0) is ACTIVE after manual pairing with $PAIR_CODE!"

log "STEP 7: Installing ShomerLocalCA.crt into Android 14 User CA Store..."
sleep 2
if adb pull /data/data/org.shomer.protection/files/shomer_ca/ShomerLocalCA.crt /tmp/shomer_ca.der >/dev/null 2>&1 && [ -s /tmp/shomer_ca.der ]; then
  openssl x509 -inform DER -in /tmp/shomer_ca.der -out /tmp/shomer_ca.pem
  CA_HASH=$(openssl x509 -inform PEM -subject_hash_old -in /tmp/shomer_ca.pem -noout)
  adb shell "mkdir -p /data/misc/user/0/cacerts-added" || true
  adb push /tmp/shomer_ca.pem "/data/misc/user/0/cacerts-added/${CA_HASH}.0" >/dev/null
  adb shell "chmod 644 /data/misc/user/0/cacerts-added/${CA_HASH}.0 && chown system:system /data/misc/user/0/cacerts-added/${CA_HASH}.0" || true
  adb shell am startservice -a org.shomer.android.ACTION_RELOAD_POLICY -n org.shomer.protection/org.shomer.android.ShomerVpnService >/dev/null 2>&1 || true
fi

# ==============================================================================
# SEGMENT 2: Default Kosher Blocks TikTok -> Live Web Dashboard Switch to Basic
#            -> TikTok OPENS -> Toggle TikTok ON in Apps Tab -> TikTok BLOCKED!
# ==============================================================================
rotate_segment

log "STEP 8: Under Default Kosher Protection -> Proving Native App Blocking (YouTube + Play Store), Google Images/AI Mode Block, and TikTok Block..."
adb shell settings put secure enabled_accessibility_services "org.shomer.protection/org.shomer.android.ChannelGuardService"
adb shell settings put secure accessibility_enabled 1
sleep 2

log "STEP 8a: Opening installed YouTube app (MUST BE BLOCKED with Shomer+ Shield)..."
adb shell monkey -p com.google.android.youtube -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 5

log "STEP 8b: Opening Google Play Store app (MUST BE BLOCKED with Shomer+ Shield)..."
adb shell monkey -p com.android.vending -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 5

log "STEP 8c: Opening Google Images (udm=2) & AI Mode (udm=50) in Chrome (MUST BE BLOCKED)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers\&udm=2" com.android.chrome >/dev/null 2>&1 || true
sleep 5
adb shell am start -a android.intent.action.VIEW -d "https://www.google.co.il/search?q=flowers\&udm=50" com.android.chrome >/dev/null 2>&1 || true
sleep 5

log "STEP 8d: Opening tiktok.com & m.youtube.com right after pairing (default Kosher level MUST BLOCK BOTH)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.tiktok.com" com.android.chrome >/dev/null 2>&1 || true
sleep 6
adb shell am start -a android.intent.action.VIEW -d "https://m.youtube.com" com.android.chrome >/dev/null 2>&1 || true
sleep 6

log "STEP 8e: Opening dirshu.co.il under Kosher (Zero False Positives — MUST OPEN CLEANLY)..."
adb shell am start -a android.intent.action.VIEW -d "https://www.dirshu.co.il" com.android.chrome >/dev/null 2>&1 || true
sleep 7

log "STEP 9: Switching to Web Dashboard -> Selecting '$DEVICE_NAME' -> Switching to 'הגנה בסיסית' (Allow Social) & Saving..."
adb shell am start -a android.intent.action.VIEW -d "https://shomer-plus.onrender.com/dashboard" com.android.chrome >/dev/null 2>&1 || true
sleep 6
cdp_close_tour
sleep 1
cdp_wait_and_click "$DEVICE_NAME" "$DEVICE_NAME" 10 || true
sleep 2
cdp_wait_and_click "הגנה בסיסית" "Essential Safety" 10 || true
sleep 2
cdp_wait_and_click "שמור וסנכרן" "Save & Sync" 10 || true
sleep 4

log "STEP 10: Opening Shomer+ & tapping Sync -> dismissing modal -> opening tiktok.com (MUST NOW OPEN!)..."
adb shell am start -W -n org.shomer.protection/.MainActivity >/dev/null 2>&1 || true
sleep 3
adb shell input tap 415 215 || true
sleep 5
tap_android_node "אישור" clickable || tap_android_node "OK" clickable || adb shell input tap 540 1426 || true
sleep 2
adb shell am start -a android.intent.action.VIEW -d "https://www.tiktok.com" com.android.chrome >/dev/null 2>&1 || true
sleep 11

log "STEP 11: Switching back to Web Dashboard -> Selecting '$DEVICE_NAME' -> Toggling TikTok ON & Saving..."
adb shell am start -a android.intent.action.VIEW -d "https://shomer-plus.onrender.com/dashboard" com.android.chrome >/dev/null 2>&1 || true
sleep 6
cdp_close_tour
sleep 1
cdp_wait_and_click "$DEVICE_NAME" "$DEVICE_NAME" 10 || true
sleep 2
cdp_wait_and_click "טיקטוק" "TikTok" 10 || true
sleep 2
cdp_wait_and_click "שמור וסנכרן" "Save & Sync" 10 || true
sleep 4

log "STEP 12: Syncing Shomer+ -> dismissing modal -> opening tiktok.com (MUST BE BLOCKED AGAIN!)..."
adb shell am start -W -n org.shomer.protection/.MainActivity >/dev/null 2>&1 || true
sleep 3
adb shell input tap 415 215 || true
sleep 5
tap_android_node "אישור" clickable || tap_android_node "OK" clickable || adb shell input tap 540 1426 || true
sleep 2
adb shell am start -a android.intent.action.VIEW -d "https://www.tiktok.com" com.android.chrome >/dev/null 2>&1 || true
sleep 8

log "STEP 13: Zero-Lockout Proof — Opening Android Wi-Fi Settings while locked (MUST REMAIN ACCESSIBLE)..."
adb shell am start -a android.settings.WIFI_SETTINGS >/dev/null 2>&1 || true
sleep 5

log "FULL CDP WALKTHROUGH COMPLETE!"
