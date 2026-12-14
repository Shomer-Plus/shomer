import type { Dictionary } from "./he";

export const en: Dictionary = {
  dir: "ltr",
  lang: "en",
  brand: {
    name: "Shomer",
    englishName: "שומר",
    tagline: "Clean on-device protection. Free forever.",
  },
  nav: {
    howItWorks: "How It Works",
    simulator: "Protection Levels",
    lockMode: "Lock Mode",
    download: "Download",
    openSource: "Open Source",
    switchLang: "עברית",
    cta: "Free Download",
  },
  hero: {
    badge: "100% Free • Open Source • Runs Locally On-Device",
    titleStart: "A clean, safe internet for every family —",
    titleHighlight: "no subscriptions, no cloud proxy.",
    subtitle:
      "A lightweight, modern binary that runs directly on your computer and phone. Blocks adult content, enforces SafeSearch, prevents bypasses — while keeping 100% of your browsing private on your device.",
    primaryCta: "Download for",
    secondaryCta: "Try Protection Levels",
    stats: [
      { value: "$0", label: "Free forever, community-built" },
      { value: "< 18MB", label: "Ultra-light memory footprint" },
      { value: "0 Cloud", label: "Traffic never hits our servers" },
    ],
  },
  howItWorks: {
    eyebrow: "On-Device Architecture",
    title: "How Shomer filters content without slowing you down",
    subtitle:
      "Instead of routing your traffic through expensive remote servers, Shomer runs a local Rust DNS filter right on your device — backed by 4 anti-bypass layers.",
    legendAllowed: "Safe site — passes directly (< 1ms)",
    legendBlocked: "Blocked content — stopped locally on-device",
    legendZeroCloud: "Zero tracking • Zero remote servers",
    layers: [
      {
        title: "Blazing-Fast Local DNS Engine",
        desc: "Written in Rust using OISD NSFW, HaGeZi, and UT1 lists. Evaluates hundreds of thousands of domains in sub-millisecond time.",
      },
      {
        title: "Automatic SafeSearch Enforcement",
        desc: "Enforces SafeSearch on Google, YouTube, Bing, and DuckDuckGo without intrusive SSL certificate decryption.",
      },
      {
        title: "Anti-Bypass Browser & Firewall Rules",
        desc: "Applies browser DoH policies and OS firewall rules (WFP / pf / nftables) to stop hardcoded external DNS and bypass proxies.",
      },
      {
        title: "100% Private by Design",
        desc: "No accounts, no cloud dashboards, no telemetry leaves your machine. Everything stays strictly on-device.",
      },
    ],
  },
  simulator: {
    eyebrow: "Interactive Simulator",
    title: "Choose the protection level that fits your home",
    subtitle:
      "Inspired by full-featured family filters — but completely free, transparent, and under your control. Test domains live and export your config.",
    levels: {
      basic: {
        name: "Basic",
        desc: "Blocks pornography, gambling, malware & phishing + enforces SafeSearch.",
      },
      family: {
        name: "Family (Recommended)",
        desc: "Complete home & kids protection including violence and bypass proxies.",
      },
      strict: {
        name: "Strict / Focus",
        desc: "Adds social media, gaming, and streaming blocks for deep focus.",
      },
      custom: {
        name: "Custom",
        desc: "Toggle every category individually to match your exact needs.",
      },
    },
    categories: {
      adult: "Adult Content & Pornography",
      gambling: "Gambling",
      malware: "Malware, Phishing & Trackers",
      violence: "Violence & Shock Content",
      vpn_bypass: "Bypass Proxies & External DoH/VPN",
      social: "Social Media (TikTok, Instagram)",
      gaming: "Gaming Sites",
      streaming: "Streaming & Entertainment",
    },
    previewTitle: "Live engine response preview:",
    statusBlocked: "Blocked Locally",
    statusSafeSearch: "SafeSearch Enforced",
    statusAllowed: "Allowed",
    downloadConfig: "Download shomer-config.json",
    downloadIosProfile: "Download iOS Profile (.mobileconfig)",
    configDownloaded: "File downloaded!",
  },
  lockMode: {
    eyebrow: "Transparent Tamper-Resistance",
    title: "Effortless to install — resilient against impulse bypass",
    subtitle:
      "No hidden backdoors and no malware-like tricks. You transparently choose the lock level that protects you or your children:",
    modes: [
      {
        badge: "For Parents & Accountability",
        title: "Guardian PIN Lock",
        desc: "A cryptographic PIN hash held by a parent or accountability partner. Without it, Shomer cannot be uninstalled or lowered.",
        command: "shomer lock-pin --pin 482910",
      },
      {
        badge: "For Self-Control",
        title: "Time-Delay Cooldown",
        desc: "Set a 24–72 hour delay in advance. Any request to unlock or uninstall only activates after the cooldown ends — defeating impulse urges.",
        command: "shomer lock-delay --hours 48",
      },
      {
        badge: "Clean & Antivirus-Safe",
        title: "One-Command Clean Uninstall",
        desc: "Zero stealth tricks, 100% open source and Windows Defender friendly. Once unlocked with your PIN or cooldown, one command removes everything cleanly.",
        command: "shomer uninstall --pin 482910",
      },
    ],
  },
  download: {
    eyebrow: "Every Device Covered",
    title: "Quick setup on every operating system",
    subtitle:
      "A single lightweight binary for desktop platforms, plus native DNS & profile options for mobile — all free and open source.",
    detectedBadge: "Detected on your device",
    platforms: {
      windows: {
        name: "Windows",
        file: "shomer-windows-x64.exe",
        size: "~4.2 MB",
        note: "Windows 10/11 (x64). Open-source code signing via SignPath Foundation.",
        installCmd: "shomer.exe apply-policies && shomer.exe start",
        uninstallCmd: "shomer.exe uninstall --pin <YOUR_PIN>",
      },
      macos: {
        name: "macOS",
        file: "shomer-macos-arm64",
        size: "~3.9 MB",
        note: "Apple Silicon & Intel. Enforces local DNS and pf firewall rules.",
        installCmd: "sudo ./shomer apply-policies && sudo ./shomer start",
        uninstallCmd: "sudo ./shomer uninstall --pin <YOUR_PIN>",
      },
      linux: {
        name: "Linux",
        file: "shomer-linux-x64",
        size: "~3.6 MB",
        note: "Ubuntu, Debian, Fedora, Arch. Integrates with nftables & systemd.",
        installCmd: "sudo ./shomer apply-policies && sudo ./shomer start",
        uninstallCmd: "sudo ./shomer uninstall --pin <YOUR_PIN>",
      },
      android: {
        name: "Android",
        file: "shomer-android.apk (Phase 4)",
        size: "Local VpnService",
        note: "On-device Android VpnService filtering without external servers, or instant Private DNS setup.",
        installCmd: "Settings > Network & Internet > Private DNS > family.cloudflare-dns.com",
        uninstallCmd: "Standard uninstall or protected via Device Owner lock",
      },
      ios: {
        name: "iOS / iPadOS",
        file: "shomer-family.mobileconfig",
        size: "~3 KB Profile",
        note: "Instant encrypted DNS profile downloadable right here + native FamilyControls app (Phase 4).",
        installCmd: "Download Profile > Settings > Profile Downloaded > Install",
        uninstallCmd: "Settings > General > VPN & Device Management > Remove Profile",
      },
    },
    installLabel: "Quick start:",
    uninstallLabel: "Clean uninstall:",
    downloadBtn: "Download for",
    copied: "Copied!",
    copy: "Copy",
  },
  openSource: {
    eyebrow: "Community & Transparency",
    title: "Built for the community, 100% open source",
    subtitle:
      "Protecting families and children should never sit behind a steep paywall. Every line of code is open to inspect, audit, and improve.",
    cards: [
      {
        title: "MIT Open-Source License",
        desc: "Inspect every line, compile the Rust binary yourself, or contribute new features and languages.",
      },
      {
        title: "Trusted Community Blocklists",
        desc: "Automatically compiled from OISD NSFW, HaGeZi, and UT1 Capitole — zero vendor lock-in.",
      },
      {
        title: "No Ads, No Subscriptions",
        desc: "No locked Pro tier and zero data harvesting. Just a clean, dependable tool for everyone.",
      },
    ],
  },
  footer: {
    tagline: "Shomer (שומר) — Free, open-source, on-device content protection for every device.",
    rights: "Built with care as a community contribution • MIT License",
  },
};
