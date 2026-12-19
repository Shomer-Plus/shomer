package org.shomer.android

/**
 * Google Play Store 2025/2026 Prominent Disclosure Contract (ADR-0033 / Issue #190).
 *
 * Google Play requires clear, prominent in-app disclosures and explicit user consent
 * BEFORE invoking `VpnService.prepare()` or opening Android `AccessibilityService` settings.
 */
object ProminentDisclosurePolicy {

    const val KEY_VPN_ACCEPTED = "prominent_disclosure_vpn_accepted"
    const val KEY_ACCESSIBILITY_ACCEPTED = "prominent_disclosure_accessibility_accepted"

    const val ACCEPT_LABEL_HE = "מאשר וממשיך"
    const val ACCEPT_LABEL_EN = "Accept & Continue"
    const val DECLINE_LABEL_HE = "לא עכשיו"
    const val DECLINE_LABEL_EN = "Not Now"

    enum class SensitivePermission {
        VPN_SERVICE,
        ACCESSIBILITY_SERVICE,
    }

    enum class GateAction {
        SHOW_DISCLOSURE,
        PROCEED_DIRECTLY,
    }

    data class DisclosureSpec(
        val permission: SensitivePermission,
        val titleHe: String,
        val titleEn: String,
        val bodyHe: String,
        val bodyEn: String,
        val bulletsHe: List<String>,
        val bulletsEn: List<String>,
        val guaranteesZeroCloudLogs: Boolean,
        val guaranteesNoAdMonetization: Boolean,
    )

    data class GateDecision(
        val action: GateAction,
        val spec: DisclosureSpec,
        val preferenceKey: String,
    )

    interface ConsentStore {
        fun isAccepted(key: String): Boolean
        fun markAccepted(key: String)
    }

    class ConsentGate(private val store: ConsentStore) {
        fun request(
            permission: SensitivePermission,
            onShowDisclosure: (DisclosureSpec, onAccept: () -> Unit, onDecline: () -> Unit) -> Unit,
            onProceed: () -> Unit,
        ): GateAction {
            val key = preferenceKeyFor(permission)
            val decision = evaluateGate(permission, store.isAccepted(key))
            return when (decision.action) {
                GateAction.PROCEED_DIRECTLY -> {
                    onProceed()
                    GateAction.PROCEED_DIRECTLY
                }
                GateAction.SHOW_DISCLOSURE -> {
                    onShowDisclosure(
                        decision.spec,
                        {
                            store.markAccepted(key)
                            onProceed()
                        },
                        { /* User declined — do not persist consent or open system prompt */ },
                    )
                    GateAction.SHOW_DISCLOSURE
                }
            }
        }
    }

    val VPN_DISCLOSURE = DisclosureSpec(
        permission = SensitivePermission.VPN_SERVICE,
        titleHe = "גילוי נאות: הפעלת סינון מקומי (VpnService)",
        titleEn = "Prominent Disclosure: Local On-Device VPN Filtering",
        bodyHe = "שומר+ משתמשת ב־Android VpnService כדי לסנן שאילתות DNS ודפי חיפוש מקומית על המכשיר בלבד (בקרת הורים והגנה מתכנים לא ראויים). התעבורה אינה מנותבת לשרתי פרסומות והיסטוריית הגלישה אינה נשמרת בענן.",
        bodyEn = "Shomer+ uses Android VpnService strictly for on-device parental control and content filtering. Traffic is never redirected for ad monetization and browsing history is never logged to external servers.",
        bulletsHe = listOf(
            "סינון מקומי בלבד על המכשיר — ללא העברת תעבורה לשרת VPN חיצוני.",
            "אפס שמירת היסטוריית גלישה בענן (Zero Cloud Logs).",
            "ללא שימוש בתעבורה לפרסומות או מונטיזציה.",
        ),
        bulletsEn = listOf(
            "100% on-device local filtering — no external VPN tunneling.",
            "Zero cloud browsing logs.",
            "Never used for ad monetization or traffic redirection.",
        ),
        guaranteesZeroCloudLogs = true,
        guaranteesNoAdMonetization = true,
    )

    val ACCESSIBILITY_DISCLOSURE = DisclosureSpec(
        permission = SensitivePermission.ACCESSIBILITY_SERVICE,
        titleHe = "גילוי נאות: חסימת אפליקציות וערוצי וואטסאפ (AccessibilityService)",
        titleEn = "Prominent Disclosure: App & WhatsApp Channel Guard",
        bodyHe = "שומר+ משתמשת בשירות הנגישות אך ורק כדי לזהות פתיחה של אפליקציות/חנויות חסומות או לשונית ערוצי וואטסאפ ולחסום אותן לפי המדיניות שלך. שומר+ אינה קוראת הודעות פרטיות, אינה מתעדת הקלדות ואינה מעלה מידע לענן.",
        bodyEn = "Shomer+ uses AccessibilityService solely to detect and block restricted apps, app stores, and WhatsApp public Channels according to your household policy. Zero keylogging, zero private message reading, zero cloud upload.",
        bulletsHe = listOf(
            "זיהוי וחסימה מקומית של אפליקציות חסומות, חנויות אפליקציות וערוצי וואטסאפ.",
            "ללא קריאת הודעות פרטיות וללא תיעוד הקלדות (Zero Keylogging).",
            "ללא העלאת מידע או תוכן מסך לענן.",
        ),
        bulletsEn = listOf(
            "Local detection and blocking of restricted apps, app stores, and WhatsApp Channels.",
            "Zero private message reading and zero keylogging.",
            "Zero screen content uploaded to external servers.",
        ),
        guaranteesZeroCloudLogs = true,
        guaranteesNoAdMonetization = true,
    )

    fun specFor(permission: SensitivePermission): DisclosureSpec = when (permission) {
        SensitivePermission.VPN_SERVICE -> VPN_DISCLOSURE
        SensitivePermission.ACCESSIBILITY_SERVICE -> ACCESSIBILITY_DISCLOSURE
    }

    fun preferenceKeyFor(permission: SensitivePermission): String = when (permission) {
        SensitivePermission.VPN_SERVICE -> KEY_VPN_ACCEPTED
        SensitivePermission.ACCESSIBILITY_SERVICE -> KEY_ACCESSIBILITY_ACCEPTED
    }

    fun canRequestSystemPermission(userAcceptedDisclosure: Boolean): Boolean = userAcceptedDisclosure

    fun evaluateGate(permission: SensitivePermission, alreadyAccepted: Boolean): GateDecision {
        val action = if (canRequestSystemPermission(alreadyAccepted)) {
            GateAction.PROCEED_DIRECTLY
        } else {
            GateAction.SHOW_DISCLOSURE
        }
        return GateDecision(
            action = action,
            spec = specFor(permission),
            preferenceKey = preferenceKeyFor(permission),
        )
    }

    fun formatMessage(spec: DisclosureSpec, isHebrew: Boolean): String {
        val body = if (isHebrew) spec.bodyHe else spec.bodyEn
        val bullets = if (isHebrew) spec.bulletsHe else spec.bulletsEn
        if (bullets.isEmpty()) return body
        val bulletText = bullets.joinToString("\n") { "• $it" }
        return "$body\n\n$bulletText"
    }
}
