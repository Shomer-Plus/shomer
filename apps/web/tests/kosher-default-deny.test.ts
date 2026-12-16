import { describe, expect, it } from "vitest";
import { COMMUNITY_BLOCKLIST_FEEDS } from "../lib/domain/community-lists";
import {
  deriveEffectiveDnsFilter,
  evaluateDomainAgainstFilter,
} from "../lib/domain/effective-blocklist";
import { KOSHER_ESSENTIAL_ALLOWLIST } from "../lib/domain/kosher-allowlist";

describe("True Default-Deny Kosher Allowlist Mode & Community Feeds (ADR-0020)", () => {
  it("enables allowlistOnly=true on kosher level and blocks unlisted sites like shein.com by default", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      blockGoogleImages: true,
    });
    expect(filter.allowlistOnly).toBe(true);

    // Unlisted sites are blocked by default_deny!
    expect(evaluateDomainAgainstFilter("shein.com", filter)).toEqual({
      blocked: true,
      reason: "default_deny",
    });
    expect(evaluateDomainAgainstFilter("il.shein.com", filter)).toEqual({
      blocked: true,
      reason: "default_deny",
    });
    expect(evaluateDomainAgainstFilter("random-unlisted-shop.co.il", filter)).toEqual({
      blocked: true,
      reason: "default_deny",
    });
  });

  it("permits curated Israeli Kosher Essentials (WhatsApp, Waze, Banks, Bit, Gov, Health) in kosher mode", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      blockGoogleImages: true,
    });
    expect(KOSHER_ESSENTIAL_ALLOWLIST.length).toBeGreaterThan(40);

    for (const essential of [
      "waze.com",
      "bankhapoalim.co.il",
      "login.leumi.co.il",
      "bitpay.co.il",
      "clalit.co.il",
      "gov.il",
      "g.whatsapp.net",
      "mail.google.com",
    ]) {
      const res = evaluateDomainAgainstFilter(essential, filter);
      expect(res.blocked, essential).toBe(false);
      expect(res.reason, essential).toBe("allowlist_match");
    }
  });

  it("still blocks Google Images/Video CDNs and WhatsApp Channels even when google.com/whatsapp.com are allowed", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      blockGoogleImages: true,
      blockedServices: ["whatsapp_channels", "youtube"],
    });

    expect(evaluateDomainAgainstFilter("www.google.com", filter).blocked).toBe(false);
    expect(evaluateDomainAgainstFilter("images.google.com", filter)).toEqual({
      blocked: true,
      reason: "explicit_block",
    });
    expect(evaluateDomainAgainstFilter("encrypted-tbn0.gstatic.com", filter)).toEqual({
      blocked: true,
      reason: "explicit_block",
    });
    expect(evaluateDomainAgainstFilter("t0.gstatic.com", filter)).toEqual({
      blocked: true,
      reason: "explicit_block",
    });
    expect(evaluateDomainAgainstFilter("lh3.googleusercontent.com", filter)).toEqual({
      blocked: true,
      reason: "explicit_block",
    });
    expect(evaluateDomainAgainstFilter("channels.whatsapp.com", filter)).toEqual({
      blocked: true,
      reason: "explicit_block",
    });
    expect(evaluateDomainAgainstFilter("youtube.com", filter)).toEqual({
      blocked: true,
      reason: "explicit_block",
    });
    // Singer/celebrity Knowledge Panel image CDNs & unfiltered search engine bypasses are blocked
    for (const cdn of [
      "i.scdn.co",
      "is1-ssl.mzstatic.com",
      "upload.wikimedia.org",
      "encrypted-tbn4.gstatic.com",
      "th.bing.com",
      "external-content.duckduckgo.com",
      "yandex.com",
      "search.brave.com",
    ]) {
      expect(evaluateDomainAgainstFilter(cdn, filter).blocked, cdn).toBe(true);
    }
  });

  it("allows user customAllowlist to open a specific domain in kosher mode while keeping others blocked", () => {
    const filter = deriveEffectiveDnsFilter({
      level: "kosher",
      customAllowlist: ["zap.co.il"],
    });

    expect(evaluateDomainAgainstFilter("www.zap.co.il", filter)).toEqual({
      blocked: false,
      reason: "allowlist_match",
    });
    expect(evaluateDomainAgainstFilter("shein.com", filter).blocked).toBe(true);
  });

  it("keeps allowlistOnly=false on family and basic levels", () => {
    const family = deriveEffectiveDnsFilter({ level: "family" });
    expect(family.allowlistOnly).toBe(false);
    expect(evaluateDomainAgainstFilter("zap.co.il", family)).toEqual({
      blocked: false,
      reason: "allowed",
    });
  });

  it("exposes verified open-source community blocklist feeds (HaGeZi, OISD)", () => {
    expect(COMMUNITY_BLOCKLIST_FEEDS.length).toBeGreaterThanOrEqual(5);
    for (const feed of COMMUNITY_BLOCKLIST_FEEDS) {
      expect(feed.sourceUrl).toMatch(/^https:\/\//);
    }
  });
});
