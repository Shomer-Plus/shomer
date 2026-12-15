# ADR-0011: Bilingual (Hebrew & English) SEO, Structured Data & OpenGraph Cards

- **Status:** Accepted
- **Date:** 2026-12-15
- **Related Issue:** #42

## Context
Shomer+ is a free, open-source content protection platform serving both Hebrew-speaking Israeli families/businesses and English-speaking global users. To compete organically in Google Search against paid providers (Internet Rimon, NetFree, Hadran, Qustodio), the web platform requires clean technical SEO, rich structured data, crisp social preview cards, and high-intent bilingual FAQ content.

## Decision
1. **Pure SEO Domain Module (`apps/web/lib/domain/seo.ts`):**
   - Centralize canonical base URL resolution (`NEXT_PUBLIC_APP_URL` → `https://shomer-plus.onrender.com`), bilingual titles/descriptions, `hreflang` alternates (`he-IL`, `en-US`, `x-default`), and JSON-LD builders (`SoftwareApplication`, `Organization`, `FAQPage`).
   - Enforce pure-domain ESLint rules with comprehensive Vitest unit tests (`apps/web/tests/seo.test.ts`).
2. **Dynamic Social Share Card (`apps/web/app/opengraph-image.tsx`):**
   - Generate a crisp `1200x630` flagship OpenGraph PNG via `next/og` (`ImageResponse`) so every WhatsApp, Telegram, Facebook, LinkedIn, and X share displays Shomer+'s brand clearly.
3. **Complete Crawlability (`sitemap.ts` & `robots.ts`):**
   - Index all public routes (`/`, `/guide`, `/support`, `/reseller`, `/dashboard`) while disallowing `/api/` and `/blocked` from search indexing.
4. **Dedicated Bilingual FAQ & Setup Guide (`/guide`):**
   - Answer high-intent search queries in natural Hebrew and English with matching `FAQPage` JSON-LD so Google can render rich expandable FAQ results.

## Consequences
- Zero external SEO SaaS cost ($0), full bilingual discoverability, and verifiable structured data under automated TDD.
