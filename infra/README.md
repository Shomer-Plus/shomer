# Shomer Self-Hosted Sync & Apple MDM (NanoMDM) Stack

This Docker Compose stack runs:
1. **`postgres`** (`postgres:16-alpine`) for persistent Shomer account, device, and policy storage via `DATABASE_URL` (zero browsing history stored).
2. **`shomer-web`** (Next.js Family Control Plane + Policy Sync API on port `6001` in dev, or behind Caddy on `${SHOMER_DOMAIN}` in prod).
3. **`nanomdm`** (Open-source Apple MDM server on port `9000` in dev, or routed behind Caddy on `${SHOMER_MDM_DOMAIN}` in prod) for Over-The-Air management of Supervised iPhones & iPads.

## Quick Start (Development)

```bash
cd infra
export SHOMER_SESSION_SECRET="your-random-32-char-secret"
export NANOMDM_API_KEY="your-nanomdm-api-key"
docker compose up -d
```

To point at an external/managed PostgreSQL instance (Supabase, Neon, RDS, Railway), override `DATABASE_URL` in your environment.

## Production Deployment (Caddy HTTPS + Postgres + NanoMDM)

```bash
cd infra
export SHOMER_DOMAIN="shomer.yourdomain.com"
export SHOMER_MDM_DOMAIN="mdm.yourdomain.com"
export SHOMER_SESSION_SECRET="your-random-32-char-secret"
export POSTGRES_PASSWORD="strong-db-password"
export NANOMDM_API_KEY="your-nanomdm-api-key"
docker compose -f docker-compose.prod.yml up -d --build
```

## Enrolling a Supervised iPhone (Zero App Store Required)
1. Put the iPhone into **Supervised Mode** once using Apple Configurator.
2. Enroll it into your NanoMDM endpoint (`https://mdm.yourdomain.com/mdm`) or install the `.mobileconfig` generated in the Shomer Family Dashboard (`/dashboard`).
3. Update protection levels anytime from `/dashboard` — policies sync locally with offline caching and zero cloud browsing logs.
