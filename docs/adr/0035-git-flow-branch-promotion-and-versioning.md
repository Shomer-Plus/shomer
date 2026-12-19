# ADR-0035: Enterprise Git Flow Promotion (`develop` → `staging` → `main`) & `0.0.0.1` Release Versioning

- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** Pushing features directly into `main` mixes daily development, QA verification, and live Production releases. Shomer+ requires a disciplined multi-environment promotion pipeline with full branch history preservation and explicit tagged releases.

## Decision

### 1. Long-Lived Environment Branches
| Branch | Environment | Purpose | Merge Policy |
| --- | --- | --- | --- |
| **`feat/*`**, **`fix/*`**, **`docs/*`**, **`chore/*`** | Local / Feature | Short-lived task branches following Conventional Commits. | PR into **`develop`**. **NEVER delete branches** (`--delete-branch` is forbidden). |
| **`develop`** | Development / Integration | Daily integration of verified feature PRs. Runs full Web CI (`typecheck`, `lint`, `vitest`, Docker Postgres, `next build`). | PR into **`staging`** when ready for pre-production QA. |
| **`staging`** | Pre-Production / QA | Full pre-release verification: Android 14 Cloud Emulator VM, Windows `windows-latest` VM build, and Neon Staging verification. | PR into **`main`** ONLY with explicit user approval. |
| **`main`** | **Production (Live)** | Live Render deployment (`https://shomer-plus.onrender.com`). Every merge into `main` is paired with an official annotated Git Tag & GitHub Release. | Protected; requires green CI + explicit user approval. |

### 2. Clean `0.0.0.1` Version Reset & Monotonic Android `versionCode`
- All human-facing release versions (`package.json`, Android `versionName`, Web `latestVersionName`, Git tags `v0.0.0.1`) reset cleanly to **`0.0.0.1`** for our first official Git Flow Production promotion (`staging` → `main`).
- Android `versionCode` remains strictly monotonic (`44`, `45`, …) per Android OS package-upgrade rules so existing user phones upgrade smoothly without `INSTALL_FAILED_VERSION_DOWNGRADE`.

## Consequences
- `main` is always clean, stable, tagged Production.
- Every branch and PR remains preserved on GitHub for complete engineering auditability.
- Clear separation between daily development (`develop`), VM/QA validation (`staging`), and live user releases (`main` + tag).
