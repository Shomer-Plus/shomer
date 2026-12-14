# Shomer+ Architecture

## High-Level Overview

```mermaid
flowchart LR
  User["Personal / Family User"] --> Web["Next.js 16 Control Plane (apps/web)"]
  Web <--> PG[("PostgreSQL (DATABASE_URL)")]
  Win["Windows Client (Shomer.exe)"] <-->|"Bearer token /api/sync/*"| Web
  And["Android App (Kotlin)"] <-->|"Bearer token /api/sync/*"| Web
  Apple["iOS & macOS (.mobileconfig)"] -.->|"Profile export"| Web
  Linux["Linux (systemd-resolved)"] -.->|"Setup script"| Web
  Win --> Lists["645K+ OISD & HaGeZi Lists + 10K LRU TTL Cache"]
```

## 1. Control Plane (`apps/web`)
- **Framework:** Next.js 16 (App Router, Turbopack, Tailwind CSS v4, TypeScript strict).
- **Database:** Normalized PostgreSQL schema (`families`, `sessions`, `devices`, `pairing_codes`, `guardian_requests`) with `ON DELETE CASCADE` and automatic idempotent schema initialization (`apps/web/lib/server/db.ts`).
- **Accounts:** Supports both `personal` (single-user self-protection) and `family` (multi-device parent management) accounts with 1-click switching.
- **Security:** `scrypt` password & PIN hashing, HMAC-SHA256 revocable session cookies, sliding-window rate limiting, Guardian PIN enforcement, and server-side `time_delay` cooldowns.

## 2. On-Device DNS Engine (`core/windows-desktop/DnsEngine.cs` & `core/agent/shomer-agent.cjs`)
- **Lookup:** `O(labels)` `HashSet` suffix walk over 645,000+ normalized domains (OISD NSFW + HaGeZi Malware/Gambling/DoH-VPN Bypass) with custom allowlist always overriding blocklist.
- **TTL Cache:** 10,000-entry bounded LRU DNS response cache with 2-byte Transaction ID rewriting (`0.35ms` warm hit vs `~65ms` cold DoH).
- **Upstream Resilience:** Direct-IP DoH (`1.1.1.3` → `1.0.0.3` → `9.9.9.9`) with UDP fallback and proper `SERVFAIL` responses on total upstream outage.

## 3. Cross-Platform Profiles
- **iOS / macOS:** Deterministic RFC 4122 UUID `.mobileconfig` XML configuring `com.apple.dnsSettings.managed` (DoH), `com.apple.WebContentFilter`, and optional `com.apple.profileRemovalPassword`.
- **Android:** Native Kotlin app with `/api/sync/*` polling, WhatsApp Channel Guard (`AccessibilityService`), and safe Private DNS guidance (never blackholes TUN traffic).
- **Linux:** POSIX-safe `shomer-linux-setup.sh` configuring `systemd-resolved` DNS-over-TLS with live health verification and `--reset` teardown.
