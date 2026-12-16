package org.shomer.android

import java.util.Locale

/**
 * Pure Domain Matcher for WhatsApp Channel Guard (ADR-0014 / SOLID SRP).
 *
 * Zero Android SDK imports — 100% unit-testable on the JVM.
 * Detects both selected Updates/Channels tabs (including unread badge suffixes like
 * "Updates, 3 new" or "עדכונים, 5 חדשים") and deep-linked Channel directory headers,
 * while never false-positiving on standard WhatsApp Chats or Calls.
 */
object ChannelGuardMatcher {

    val DEFAULT_BLOCKED_LABELS: Set<String> = setOf(
        "channels",
        "find channels",
        "explore channels",
        "updates",
        "ערוצים",
        "חיפוש ערוצים",
        "גילוי ערוצים",
        "גלה ערוצים",
        "עקוב אחרי ערוצים",
        "עדכונים",
    )

    private val CHANNEL_HEADER_MARKERS: Set<String> = setOf(
        "find channels",
        "explore channels",
        "create channel",
        "stay updated on topics",
        "חיפוש ערוצים",
        "גילוי ערוצים",
        "גלה ערוצים",
        "יצירת ערוץ",
        "עקוב אחרי ערוצים",
    )

    fun isBlockedTabLabel(
        rawText: String?,
        blockedLabels: Set<String> = DEFAULT_BLOCKED_LABELS,
    ): Boolean {
        val text = normalize(rawText) ?: return false
        for (rawLabel in blockedLabels) {
            val label = normalize(rawLabel) ?: continue
            if (text == label) return true
            // Match badge-annotated labels: "updates, 3 new", "updates (2)", "עדכונים, 5 חדשים"
            if (text.startsWith("$label,") ||
                text.startsWith("$label ") ||
                text.startsWith("$label(") ||
                text.startsWith("$label:")
            ) {
                return true
            }
        }
        return false
    }

    fun isChannelDirectoryHeader(rawText: String?): Boolean {
        val text = normalize(rawText) ?: return false
        return CHANNEL_HEADER_MARKERS.any { marker -> text == marker || text.contains(marker) }
    }

    private fun normalize(raw: String?): String? {
        val trimmed = raw?.trim()?.lowercase(Locale.US) ?: return null
        return trimmed.ifEmpty { null }
    }
}
