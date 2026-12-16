"""
Shomer+ Zero-Log Deep Content Proxy — mitmproxy Addon (ADR-0021 / ADR-0022).

Syncs policy live from SHOMER_SERVER_URL/api/sync/policy using SHOMER_DEVICE_TOKEN.
Strictly Zero-Log: never logs or stores queried URLs, hostnames, or user traffic.
"""

from __future__ import annotations

import json
import os
import threading
import time
import urllib.request

from mitmproxy import http

from filter_core import (
    ShomerProxyPolicy,
    render_blocked_html,
    should_block_request,
    should_block_response_content_type,
    strip_html_content,
)


class ShomerDeepProxyAddon:
    def __init__(self) -> None:
        self.server_url = os.environ.get("SHOMER_SERVER_URL", "https://shomer-plus.onrender.com").rstrip("/")
        self.device_token = os.environ.get("SHOMER_DEVICE_TOKEN", "").strip()
        self.sync_interval = int(os.environ.get("SHOMER_SYNC_INTERVAL_SEC", "60"))
        self._policy = ShomerProxyPolicy(
            block_images=os.environ.get("SHOMER_BLOCK_IMAGES", "true").lower() == "true",
            block_videos=os.environ.get("SHOMER_BLOCK_VIDEOS", "true").lower() == "true",
            block_news=os.environ.get("SHOMER_BLOCK_NEWS", "false").lower() == "true",
            block_ai_mode=os.environ.get("SHOMER_BLOCK_AI_MODE", "true").lower() == "true",
            block_ads=os.environ.get("SHOMER_BLOCK_ADS", "true").lower() == "true",
        )
        self._lock = threading.Lock()
        if self.device_token:
            t = threading.Thread(target=self._sync_loop, daemon=True)
            t.start()

    def _sync_loop(self) -> None:
        while True:
            self._sync_once()
            time.sleep(max(15, self.sync_interval))

    def _sync_once(self) -> None:
        try:
            req = urllib.request.Request(
                f"{self.server_url}/api/sync/policy",
                headers={"Authorization": f"Bearer {self.device_token}", "Accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            dns = data.get("effectiveDnsFilter") or {}
            tabs = data.get("googleTabGuard") or {}
            next_policy = ShomerProxyPolicy(
                block_images=bool(tabs.get("blockImages", False)),
                block_videos=bool(tabs.get("blockVideos", False)),
                block_news=bool(tabs.get("blockNews", False)),
                block_ai_mode=bool(tabs.get("blockAiMode", False)),
                block_ads=bool(tabs.get("blockAds", True)),
                allowlist_only=bool(dns.get("allowlistOnly", False)),
                blocked_domains=frozenset(d.lower() for d in dns.get("blockedDomains", [])),
                allowed_domains=frozenset(d.lower() for d in dns.get("allowedDomains", [])),
            )
            with self._lock:
                self._policy = next_policy
        except Exception:
            # Keep last known policy on transient network issues
            pass

    def _get_policy(self) -> ShomerProxyPolicy:
        with self._lock:
            return self._policy

    def request(self, flow: http.HTTPFlow) -> None:
        policy = self._get_policy()
        blocked, reason = should_block_request(flow.request.pretty_url, flow.request.pretty_host, policy)
        if blocked:
            if reason.startswith("ad_"):
                if flow.request.path.lower().endswith(".js"):
                    flow.response = http.Response.make(
                        200,
                        b"/* blocked by shomer+ */",
                        {
                            "Content-Type": "application/javascript; charset=utf-8",
                            "Cache-Control": "no-store",
                            "X-Shomer-Zero-Log": "true",
                        },
                    )
                else:
                    flow.response = http.Response.make(
                        204,
                        b"",
                        {"Cache-Control": "no-store", "X-Shomer-Zero-Log": "true"},
                    )
                return

            flow.response = http.Response.make(
                403,
                render_blocked_html(reason).encode("utf-8"),
                {
                    "Content-Type": "text/html; charset=utf-8",
                    "Cache-Control": "no-store",
                    "X-Shomer-Zero-Log": "true",
                },
            )

    def response(self, flow: http.HTTPFlow) -> None:
        if not flow.response:
            return
        policy = self._get_policy()
        ct = flow.response.headers.get("content-type", "")

        if should_block_response_content_type(ct, policy):
            flow.response = http.Response.make(
                204,
                b"",
                {"Cache-Control": "no-store", "X-Shomer-Zero-Log": "true"},
            )
            return

        if "text/html" in ct.lower() and flow.response.text:
            flow.response.text = strip_html_content(flow.response.text, policy)
            flow.response.headers["Cache-Control"] = "no-store"
            flow.response.headers["X-Shomer-Zero-Log"] = "true"


addons = [ShomerDeepProxyAddon()]
