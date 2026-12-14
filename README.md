# Shomer (שומר) — Free, Open-Source, On-Device Content Protection

**Shomer** is a free, open-source, lightweight, bilingual (Hebrew RTL & English LTR) content protection suite that runs **100% on-device** — zero cloud proxy, zero tracking, zero monthly fees.

## Monorepo Structure

- `apps/web` — Bilingual Next.js + TypeScript + Tailwind + shadcn/ui website, interactive protection simulator, OS-aware downloads, and iOS/desktop config generator.
- `core/filter-engine` — Lightweight single-binary Rust local DNS filter, SafeSearch enforcer, anti-bypass policy helper, and transparent opt-in Lock Mode (Guardian PIN & Time-Delay).
- `lists/builder` — Automated blocklist compiler combining OISD NSFW, HaGeZi, and UT1 categories into compact category bundles.
- `.github/workflows` — Automated cross-platform builds (Windows, macOS, Linux) and daily blocklist updates.

## Quick Start (Web App)

```bash
cd apps/web
pnpm install
pnpm dev
```

## Quick Start (Rust Filter Engine)

```bash
cd core/filter-engine
cargo build --release
```

## License

MIT License — free forever for families, schools, and individuals.
