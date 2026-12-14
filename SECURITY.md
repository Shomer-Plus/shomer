# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `1.x` (`main`) | Yes |

## Security & Privacy Guarantees

- **Zero Cloud Browsing History:** DNS queries are evaluated locally on the user's device. The Shomer+ control plane stores only account credentials (scrypt-hashed), device policy rules, and sync timestamps.
- **Revocable Sessions:** Web sessions are HMAC-SHA256 signed cookies backed by the PostgreSQL `sessions` table and revoked immediately on logout.
- **Rate Limiting & PIN Enforcement:** Authentication, pairing, and Guardian PIN endpoints are rate-limited. Locked devices enforce Guardian PIN checks across policy downgrades, device deletion, and re-pairing.
- **Anti-Lockout Network Safety:** Every desktop release bundles a standalone recovery script (`Reset-ShomerNetwork.ps1`) and Start Menu emergency reset command (`Shomer.exe --emergency-reset`).

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities, filter bypasses that expose private data, or installer safety bugs.

Instead, report privately via **GitHub Security Advisories** (`Security` → `Advisories` → `Report a vulnerability` on `Shomer-Plus/shomer`).

Please include:
- A clear description of the issue and affected component (`apps/web`, `core/windows-desktop`, `mobile/android`, etc.)
- Minimal reproduction steps
- Potential impact

We aim to acknowledge reports within 48 hours and release a fix as quickly as possible.
