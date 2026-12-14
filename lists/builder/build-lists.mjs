import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * All 8 Shomer filter engine categories.
 * Each category combines public DNS blocklist feeds with curated baseline seed domains.
 */
const CATEGORIES = {
  adult: {
    urls: [
      "https://nsfw.oisd.nl/domainswild2",
    ],
    seeds: [
      "pornhub.com",
      "xvideos.com",
      "xnxx.com",
      "xhamster.com",
      "onlyfans.com",
      "redtube.com",
      "youporn.com",
      "chaturbate.com",
    ],
  },
  malware: {
    urls: [
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt",
    ],
    seeds: [
      "malware.testing.google.test",
      "testsafebrowsing.appspot.com",
    ],
  },
  gambling: {
    urls: [
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/gambling.mini-onlydomains.txt",
    ],
    seeds: [
      "bet365.com",
      "draftkings.com",
      "fanduel.com",
      "pokerstars.com",
      "888casino.com",
      "betway.com",
    ],
  },
  violence: {
    urls: [
      "https://blocklistproject.github.io/Lists/abuse.txt",
    ],
    seeds: [
      "livegore.com",
      "kaotic.com",
      "theync.com",
      "crazyshit.com",
      "documentingreality.com",
    ],
  },
  vpn_bypass: {
    urls: [
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/doh-vpn-proxy-bypass-onlydomains.txt",
    ],
    seeds: [
      "dns.google",
      "cloudflare-dns.com",
      "mozilla.cloudflare-dns.com",
      "dns.quad9.net",
      "doh.opendns.com",
      "nordvpn.com",
      "expressvpn.com",
      "protonvpn.com",
      "mullvad.net",
      "surfshark.com",
      "hide.me",
      "proxysite.com",
    ],
  },
  social: {
    urls: [
      "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/social-onlydomains.txt",
    ],
    seeds: [
      "tiktok.com",
      "instagram.com",
      "facebook.com",
      "fbcdn.net",
      "snapchat.com",
      "x.com",
      "twitter.com",
      "reddit.com",
      "threads.net",
      "pinterest.com",
      "tumblr.com",
      "discord.com",
    ],
  },
  gaming: {
    urls: [],
    seeds: [
      "roblox.com",
      "rbxcdn.com",
      "steampowered.com",
      "steamcommunity.com",
      "epicgames.com",
      "fortnite.com",
      "minecraft.net",
      "ea.com",
      "riotgames.com",
      "leagueoflegends.com",
      "blizzard.com",
      "battle.net",
      "xbox.com",
      "playstation.com",
      "nintendo.com",
      "poki.com",
      "crazygames.com",
      "miniclip.com",
      "itch.io",
    ],
  },
  streaming: {
    urls: [],
    seeds: [
      "youtube.com",
      "youtu.be",
      "googlevideo.com",
      "ytimg.com",
      "netflix.com",
      "nflxvideo.net",
      "twitch.tv",
      "ttvnw.net",
      "hulu.com",
      "disneyplus.com",
      "max.com",
      "primevideo.com",
      "vimeo.com",
      "dailymotion.com",
      "kick.com",
      "rumble.com",
      "crunchyroll.com",
      "peacocktv.com",
      "paramountplus.com",
    ],
  },
};

const RFC_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function extractDomain(line) {
  const withoutComment = line.split("#")[0].trim().toLowerCase();
  if (
    !withoutComment ||
    withoutComment.startsWith("!") ||
    withoutComment.startsWith("@@")
  ) {
    return null;
  }
  const cleaned = withoutComment
    .replace(/^\|\|/, "")
    .replace(/\^.*$/, "")
    .replace(/^0\.0\.0\.0\s+/, "")
    .replace(/^127\.0\.0\.1\s+/, "")
    .replace(/^::1\s+/, "")
    .replace(/^\*\./, "")
    .trim();
  if (
    !cleaned ||
    cleaned.length > 253 ||
    cleaned === "localhost.localdomain" ||
    !RFC_HOSTNAME_RE.test(cleaned)
  ) {
    return null;
  }
  return cleaned;
}

async function buildCategory(name, config, outDir, offline) {
  const domains = new Set();

  for (const seed of config.seeds) {
    const domain = extractDomain(seed);
    if (domain) domains.add(domain);
  }

  if (!offline) {
    for (const url of config.urls) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        for (const line of text.split(/\r?\n/)) {
          const domain = extractDomain(line);
          if (domain) {
            domains.add(domain);
          }
        }
      } catch (err) {
        process.stderr.write(
          `[Shomer Lists] Warning: failed fetching ${url} for "${name}" (${err.message}); continuing with remaining sources/seeds.\n`
        );
      }
    }
  }

  const sorted = Array.from(domains).sort();
  const target = path.join(outDir, `${name}.txt`);
  await writeFile(target, `${sorted.join("\n")}\n`, "utf8");
  return { name, count: sorted.length, target };
}

async function main() {
  const offline = process.argv.includes("--offline") || process.env.SHOMER_LISTS_OFFLINE === "1";
  const outDir = path.resolve(__dirname, "dist");
  await mkdir(outDir, { recursive: true });

  const manifest = {};
  for (const [name, config] of Object.entries(CATEGORIES)) {
    const result = await buildCategory(name, config, outDir, offline);
    manifest[name] = { count: result.count, file: `${name}.txt` };
    process.stdout.write(`[Shomer Lists] ${result.name}: ${result.count} domains -> ${result.target}\n`);
  }

  const manifestPath = path.join(outDir, "manifest.json");
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  process.stdout.write(`[Shomer Lists] Wrote manifest (${Object.keys(manifest).length} categories) -> ${manifestPath}\n`);
}

main().catch((err) => {
  process.stderr.write(`[Shomer Lists] Error: ${err.message}\n`);
  process.exit(1);
});
