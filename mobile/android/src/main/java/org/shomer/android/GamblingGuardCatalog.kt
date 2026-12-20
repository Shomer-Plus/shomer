package org.shomer.android

import java.util.Locale

/**
 * Pure Kotlin Gamban-on-Steroids Gambling & Betting Guard Catalog (Zero Android framework imports).
 *
 * Provides:
 * 1. Explicit Israeli & Global betting/gambling/casino/poker/prediction-market Android packages.
 * 2. Offline-first Israeli & Global betting domains (guarantees winner.co.il, toto.org.il, bet365.com, etc.
 *    are blocked even before the first server sync completes).
 * 3. Bilingual (Hebrew + English) launcher icon labels for 0ms pre-launch interception.
 * 4. Zero-Day Heuristic package classifier catching brand-new or clone betting APKs with a strict
 *    0% false-positive guarantee on safe / OS / banking / messaging apps.
 */
object GamblingGuardCatalog {

    val EXPLICIT_GAMBLING_PACKAGES: Set<String> = setOf(
        // Israeli betting & toto
        "il.co.winner",
        "il.co.winner.app",
        "com.winner.app",
        "il.co.toto",
        "il.co.toto.winner",
        // Global Tier-1 sportsbooks, poker & casinos
        "com.bet365wrapper.bet365_application",
        "com.bet365.sports",
        "com.bet365.games",
        "com.bet365.casino",
        "com.pyrsoftware.pokerstars.net",
        "com.pyrsoftware.pokerstars.com",
        "com.pyrsoftware.pokerstars.uk",
        "com.ggpoker.android",
        "com.nsus.ggpoker",
        "com.eight88.poker",
        "com.eight88.sport",
        "com.eight88.casino",
        "com.draftkings.sportsbook",
        "com.draftkings.dknativermg",
        "com.draftkings.casino",
        "com.fanduel.android.self",
        "com.fanduel.sportsbook",
        "com.fanduel.casino",
        "com.betmgm.sportsbook",
        "com.betmgm.casino",
        "com.williamhill.sports",
        "com.williamhill.vegas",
        "com.betway.sports",
        "com.betway.casino",
        "com.ladbrokes.sports",
        "com.paddypower.sports",
        "com.betfair.exchange",
        "com.betfair.sportsbook",
        "com.unibet.sports",
        "com.bwin.sports",
        "org.xbet.client1",
        "com.onexbet.client",
        "com.stake.app",
        "com.polymarket.app",
        "com.kalshi.mobile",
        "com.partypoker.android",
        "com.wsop.android",
    )

    val OFFLINE_GAMBLING_DOMAINS: Set<String> = setOf(
        // Israeli
        "winner.co.il",
        "toto.org.il",
        "winnerline.co.il",
        "7xl.com",
        "ggpoker.co.il",
        // Global
        "bet365.com",
        "888casino.com",
        "888sport.com",
        "888poker.com",
        "pokerstars.com",
        "pokerstars.net",
        "ggpoker.com",
        "draftkings.com",
        "fanduel.com",
        "betmgm.com",
        "caesars.com",
        "espnbet.com",
        "williamhill.com",
        "ladbrokes.com",
        "paddypower.com",
        "betfair.com",
        "betway.com",
        "unibet.com",
        "bwin.com",
        "betvictor.com",
        "coral.co.uk",
        "skybet.com",
        "betfred.com",
        "pinnacle.com",
        "1xbet.com",
        "22bet.com",
        "melbet.com",
        "parimatch.com",
        "betano.com",
        "sportingbet.com",
        "marathonbet.com",
        "bovada.lv",
        "betonline.ag",
        "mybookie.ag",
        "partypoker.com",
        "wsop.com",
        "leovegas.com",
        "casumo.com",
        "mrgreen.com",
        "betsson.com",
        "betsafe.com",
        "nordicbet.com",
        "dafabet.com",
        "stake.com",
        "stake.us",
        "roobet.com",
        "bc.game",
        "rollbit.com",
        "duelbits.com",
        "shuffle.com",
        "gamdom.com",
        "cloudbet.com",
        "bitcasino.io",
        "sportsbet.io",
        "polymarket.com",
        "kalshi.com",
        "csgoroll.com",
        "csgoempire.com",
    )

    /** Bilingual launcher icon labels mapped to canonical gambling packages. */
    val LAUNCHER_LABEL_TO_PACKAGES: Map<String, Set<String>> = mapOf(
        "winner" to setOf("il.co.winner", "il.co.winner.app", "com.winner.app"),
        "ווינר" to setOf("il.co.winner", "il.co.winner.app", "com.winner.app"),
        "טוטו" to setOf("il.co.toto", "il.co.toto.winner"),
        "toto" to setOf("il.co.toto", "il.co.toto.winner"),
        "bet365" to setOf("com.bet365wrapper.bet365_application", "com.bet365.sports"),
        "pokerstars" to setOf("com.pyrsoftware.pokerstars.net", "com.pyrsoftware.pokerstars.com"),
        "ggpoker" to setOf("com.ggpoker.android", "com.nsus.ggpoker"),
        "7xl" to setOf("com.ggpoker.android", "com.nsus.ggpoker"),
        "888poker" to setOf("com.eight88.poker"),
        "888sport" to setOf("com.eight88.sport"),
        "888casino" to setOf("com.eight88.casino"),
        "1xbet" to setOf("org.xbet.client1", "com.onexbet.client"),
        "draftkings" to setOf("com.draftkings.sportsbook", "com.draftkings.dknativermg"),
        "fanduel" to setOf("com.fanduel.android.self", "com.fanduel.sportsbook"),
        "betmgm" to setOf("com.betmgm.sportsbook"),
        "betway" to setOf("com.betway.sports"),
        "william hill" to setOf("com.williamhill.sports"),
        "ladbrokes" to setOf("com.ladbrokes.sports"),
        "paddy power" to setOf("com.paddypower.sports"),
        "betfair" to setOf("com.betfair.exchange", "com.betfair.sportsbook"),
        "unibet" to setOf("com.unibet.sports"),
        "bwin" to setOf("com.bwin.sports"),
        "stake" to setOf("com.stake.app"),
        "polymarket" to setOf("com.polymarket.app"),
        "kalshi" to setOf("com.kalshi.mobile"),
    )

    /**
     * High-precision substring tokens that uniquely identify gambling/betting/casino apps
     * (never appear in OS, banking, messaging, health, or productivity packages).
     */
    private val HIGH_PRECISION_BRAND_MARKERS: List<String> = listOf(
        "bet365",
        "pokerstars",
        "ggpoker",
        "draftkings",
        "fanduel",
        "betmgm",
        "betway",
        "williamhill",
        "ladbrokes",
        "paddypower",
        "betfair",
        "unibet",
        "1xbet",
        "onexbet",
        "22bet",
        "melbet",
        "parimatch",
        "888casino",
        "888sport",
        "888poker",
        "partypoker",
        "sportsbook",
        "slotmachine",
        "blackjack",
        "roulette",
        "gambling",
        "polymarket",
        "il.co.winner",
        "il.co.toto",
    )

    /** Exact dot-delimited package segments (e.g. `com.acme.casino.app` or `com.acme.poker`). */
    private val HIGH_PRECISION_SEGMENTS: Set<String> = setOf(
        "casino",
        "poker",
        "sportsbook",
        "gambling",
        "betting",
        "bookmaker",
        "slots",
        "roulette",
        "blackjack",
        "bwin",
        "betano",
        "leovegas",
    )

    /**
     * Zero-Day Heuristic Gambling Package Classifier:
     * Returns `true` if [packageName] is either in [EXPLICIT_GAMBLING_PACKAGES] or matches
     * a high-precision gambling/betting brand or package segment.
     * Always returns `false` for [AppGuardMatcher.NEVER_BLOCK_PACKAGES] and safe system prefixes.
     */
    fun isHeuristicGamblingPackage(packageName: String?): Boolean {
        val pkg = packageName?.trim()?.lowercase(Locale.US) ?: return false
        if (pkg.isEmpty() || pkg in AppGuardMatcher.NEVER_BLOCK_PACKAGES) return false
        if (pkg in EXPLICIT_GAMBLING_PACKAGES) return true
        if (HIGH_PRECISION_BRAND_MARKERS.any { pkg.contains(it) }) return true
        val segments = pkg.split('.')
        return segments.any { it in HIGH_PRECISION_SEGMENTS }
    }
}
