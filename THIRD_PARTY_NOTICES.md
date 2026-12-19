# Third-Party Notices & Open-Source Attributions

Shomer+ (`content-protection`) is licensed under the **MIT License**.
We gratefully acknowledge and comply with the licenses of the open-source projects, models, and community blocklist feeds that inform or power Shomer+:

## 1. Community DNS Blocklist Data Feeds (Runtime Data)
Shomer+ consumes raw domain lists as factual runtime filtering data and does not incorporate GPL source code into its MIT codebase:
- **HaGeZi DNS Blocklists** (`https://github.com/hagezi/dns-blocklists`) — Maintained by Gerd Zimmermann (HaGeZi). Feeds referenced: NSFW, Gambling, Threat Intelligence Feeds (TIF), Encrypted DNS / VPN / Proxy Bypass.
- **OISD Blocklists** (`https://oisd.nl`) — Maintained by Sjors (OISD) for zero-breakage ad/tracker/malware filtering.
- **StevenBlack Hosts** (`https://github.com/StevenBlack/hosts`) — Unified hosts community curation (MIT).

## 2. Permissive Open-Source Models & Libraries
- **GantMan `nsfw_model`** (`https://github.com/GantMan/nsfw_model`) — **MIT License**. Planned for offline on-device TensorFlow Lite NSFW image classification (ADR-0032).
- **RethinkDNS** (`https://github.com/celzero/rethink-app`) — **Apache License 2.0**. Architectural reference for on-device compiled trie blocklists and Android `VpnService` per-app firewall design.
- **Blocky** (`https://github.com/0xERR0R/blocky`) — **Apache License 2.0**. Architectural reference for lightweight CNAME uncloaking and multi-upstream DNS failover.
- **Next.js, React, Tailwind CSS, Lucide Icons, shadcn/ui, Framer Motion** — **MIT License**.

## 3. Clean-Room Architectural References (No Source Code Copied)
- **AdGuard Home** (`https://github.com/AdguardTeam/AdGuardHome`, GPL-3.0) — Referenced purely for public DNS protocol standards (CNAME uncloaking, SafeSearch CNAME rewrites, DNS rebinding protection); implemented clean-room in Shomer+.
