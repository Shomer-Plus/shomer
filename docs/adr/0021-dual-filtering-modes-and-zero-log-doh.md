# ADR-0021: Dual Filtering Modes (Local On-Device vs Zero-Log Cloud DoH) & Open-Source Deep Proxy Path

## Status
Accepted (2026-12-16)

## Context
Users of an open-source content protection platform have different needs and trust models:
1. Some want **100% on-device local filtering** (`$0`, zero traffic leaving the device to Shomer+ servers).
2. Others want **Zero-Log Cloud DoH filtering** (`$0`, encrypted RFC 8484 DNS queries routed through Shomer+ with RAM-only community HaGeZi blocklists and zero query logging).
3. Advanced families, schools, and self-hosters want an optional **Deep Content Proxy** (`cloud_deep_proxy`) for stripping inline `base64` images and filtering search keywords on their own Docker VPS.

## Decision
1. **Canonical `FilteringMode` (`lib/domain/filtering-mode.ts`):**
   - `local_on_device` (strictness 1, default)
   - `cloud_zero_log_doh` (strictness 2, zero-log RFC 8484 DoH with RAM-only HaGeZi enrichment)
   - `cloud_deep_proxy` (strictness 3, custom HTTPS proxy endpoint for self-hosted `shomer-proxy`)
2. **Lock Enforcement:** Moving from a stricter mode to a looser mode triggers `isPolicyLoosening()`, protected by `guardian_pin` and `time_delay`.
3. **Zero-Log Contract:** `/api/doh/[token]` never logs queried domains to stdout/stderr or PostgreSQL; all community lists are loaded into memory only.
4. **Anti-Lockout Failover:** On Android `ShomerVpnService`, `cloud_zero_log_doh` automatically fails over to family-safe UDP (`1.1.1.3` / `94.140.14.15`) if the cloud DoH endpoint is unreachable, guaranteeing internet never breaks.
