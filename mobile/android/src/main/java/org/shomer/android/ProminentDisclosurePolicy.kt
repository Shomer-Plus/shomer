package org.shomer.android

/**
 * Google Play Store 2025/2026 Prominent Disclosure Contract (ADR-0033 / Issue #190).
 *
 * Google Play requires clear, prominent in-app disclosures and explicit user consent
 * BEFORE invoking `VpnService.prepare()` or opening Android `AccessibilityService` settings.
 */
object ProminentDisclosurePolicy {

    enum class SensitivePermission {
        VPN_SERVICE,
        ACCESSIBILITY_SERVICE,
    }

    data class DisclosureSpec(
        val permission: SensitivePermission,
        val titleHe: String,
        val titleEn: String,
        val bodyHe: String,
        val bodyEn: String,
        val guaranteesZeroCloudLogs: Boolean,
        val guaranteesNoAdMonetization: Boolean,
    )

    val VPN_DISCLOSURE = DisclosureSpec(
        permission = SensitivePermission.VPN_SERVICE,
        titleHe = "גילוי נאות: הפעלת סינון מקומי (VpnService)",
        titleEn = "Prominent Disclosure: Local On-Device VPN Filtering",
        bodyHe = "שומר+ משתמשת ב־Android VpnService כדי לסנן שאילתות DNS ודפי חיפוש מקומית על המכשיר בלבד (בקרת הורים והגנה מתכנים לא ראויים). התעבורה אינה מנותבת לשרתי פרסומות והיסטוריית הגלישה אינה נשמרת בענן.",
        bodyEn = "Shomer+ uses Android VpnService strictly for on-device parental control and content filtering. Traffic is never redirected for ad monetization and browsing history is never logged to external servers.",
        guaranteesZeroCloudLogs = true,
        guaranteesNoAdMonetization = true,
    )

    val ACCESSIBILITY_DISCLOSURE = DisclosureSpec(
        permission = SensitivePermission.ACCESSIBILITY_SERVICE,
        titleHe = "גילוי נאות: חסימת אפליקציות וערוצי וואטסאפ (AccessibilityService)",
        titleEn = "Prominent Disclosure: App & WhatsApp Channel Guard",
        bodyHe = "שומר+ משתמשת בשירות הנגישות אך ורק כדי לזהות פתיחה של אפליקציות/חנויות חסומות או לשונית ערוצי וואטסאפ ולחסום אותן לפי המדיניות שלך. שומר+ אינה קוראת הודעות פרטיות, אינה מתעדת הקלדות ואינה מעלה מידע לענן.",
        bodyEn = "Shomer+ uses AccessibilityService solely to detect and block restricted apps, app stores, and WhatsApp public Channels according to your household policy. Zero keylogging, zero private message reading, zero cloud upload.",
        guaranteesZeroCloudLogs = true,
        guaranteesNoAdMonetization = true,
    )

    fun specFor(permission: SensitivePermission): DisclosureSpec = when (permission) {
        SensitivePermission.VPN_SERVICE -> VPN_DISCLOSURE
        SensitivePermission.ACCESSIBILITY_SERVICE -> ACCESSIBILITY_DISCLOSURE
    }

    fun canRequestSystemPermission(userAcceptedDisclosure: Boolean): Boolean = userAcceptedDisclosure
}
