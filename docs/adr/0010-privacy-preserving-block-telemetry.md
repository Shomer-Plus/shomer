# ADR-0010: Privacy-Preserving Aggregate Block Telemetry

- **Status:** Accepted
- **Date:** 2026-12-15
- **Related Issue:** #10

## Context
Parents and business owners want reassurance that Shomer+ is actively working in the background (e.g., "38 blocked attempts today across Social Media & Adult categories"), similar to NextDNS and Internet Rimon reports. However, Shomer+'s core privacy promise forbids storing browsing history or allowed URLs on our servers.

## Decision
1. **Strict Privacy-First Data Model (`apps/web/lib/domain/block-stats.ts`):**
   - Only store **aggregate integer counters per canonical category** (`adult`, `gambling`, `malware`, `social`, `youtube`, `images`, `custom`) plus a `lastUpdatedAt` ISO timestamp.
   - **Never** accept, transmit, or persist allowed domains, visited URLs, search queries, or IP addresses.
   - `sanitizeBlockStatsInput()` strictly strips any unknown keys, coerces negative/non-finite numbers to `0`, and caps counters safely.
2. **Dashboard Presentation:**
   - Display a calm, clean **"סטטיסטיקת הגנה פרטית" (Private Protection Summary)** card inside the Device Editor showing total blocked attempts, top blocked categories, and an explicit `"ללא שמירת היסטוריית גלישה"` (Zero Browsing History Stored) badge.

## Consequences
- Gives parents and shopkeepers tangible, real-time proof of protection while preserving 100% zero-log browsing privacy.
