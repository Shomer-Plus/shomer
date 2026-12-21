package org.shomer.protection

import android.content.Context
import android.content.SharedPreferences
import android.util.Xml
import org.shomer.android.ProminentDisclosurePolicy
import org.xmlpull.v1.XmlPullParser
import java.io.File
import java.io.FileInputStream

/**
 * Persistent local state for the paired Shomer Android device and its latest synced policy.
 */
class ShomerPrefs(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    companion object {
        private const val PREFS_NAME = "shomer_protection_prefs"
        const val DEFAULT_SERVER_URL = "https://shomer-plus.onrender.com"

        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_DEVICE_TOKEN = "device_token"
        private const val KEY_DEVICE_NAME = "device_name"
        private const val KEY_POLICY_LEVEL = "policy_level"
        private const val KEY_POLICY_VERSION = "policy_version"
        private const val KEY_BLOCK_WHATSAPP_CHANNELS = "block_whatsapp_channels"
        private const val KEY_ENFORCE_SAFE_SEARCH = "enforce_safe_search"
        private const val KEY_BLOCK_GOOGLE_IMAGES = "block_google_images"
        private const val KEY_BLOCKED_SERVICES = "blocked_services"
        private const val KEY_LOCK_MODE = "lock_mode"
        private const val KEY_LAST_SYNCED_AT = "last_synced_at"
        private const val KEY_LATEST_REQUEST_STATUS = "latest_request_status"
        private const val KEY_LATEST_REQUEST_REASON = "latest_request_reason"
        private const val KEY_CHANNEL_GUARD_LABELS = "channel_guard_labels"
        private const val KEY_IS_HEBREW = "is_hebrew"
        private const val KEY_BLOCKED_DOMAINS = "blocked_domains"
        private const val KEY_ALLOWED_DOMAINS = "allowed_domains"
        private const val KEY_UPSTREAM_DNS = "upstream_dns"
        private const val KEY_BLOCKED_COUNT = "blocked_count"
        private const val KEY_LAST_NOTIFIED_VERSION_CODE = "last_notified_version_code"
        private const val KEY_BATTERY_CONFIRMED = "battery_confirmed_by_user"
        private const val KEY_ALLOWLIST_ONLY = "allowlist_only"
        private const val KEY_FILTERING_MODE = "filtering_mode"
        private const val KEY_CUSTOM_PROXY_URL = "custom_proxy_url"
        private const val KEY_BLOCKED_APP_PACKAGES = "blocked_app_packages"
        private const val KEY_BLOCK_GOOGLE_VIDEOS = "block_google_videos"
        private const val KEY_BLOCK_GOOGLE_NEWS = "block_google_news"
        private const val KEY_BLOCK_GOOGLE_AI_MODE = "block_google_ai_mode"
        private const val KEY_BLOCK_GOOGLE_SHOPPING = "block_google_shopping"
        private const val KEY_HIDE_APP_STORE = "hide_app_store"
        private const val KEY_ALLOWED_APP_PACKAGES = "allowed_app_packages"

        val DEFAULT_UPSTREAM_DNS: List<String> = listOf("1.1.1.3", "94.140.14.15", "185.228.168.168")

        val DEFAULT_CHANNEL_GUARD_LABELS: Set<String> = setOf(
            "Channels",
            "Find channels",
            "Updates",
            "ערוצים",
            "חיפוש ערוצים",
            "עדכונים",
        )
    }

    var serverUrl: String
        get() = prefs.getString(KEY_SERVER_URL, DEFAULT_SERVER_URL)?.ifBlank { DEFAULT_SERVER_URL }
            ?: DEFAULT_SERVER_URL
        set(value) {
            prefs.edit().putString(KEY_SERVER_URL, value.trim().ifBlank { DEFAULT_SERVER_URL }).apply()
        }

    var isHebrew: Boolean
        get() = prefs.getBoolean(KEY_IS_HEBREW, true)
        set(value) {
            prefs.edit().putBoolean(KEY_IS_HEBREW, value).apply()
        }

    var deviceId: String
        get() = prefs.getString(KEY_DEVICE_ID, "") ?: ""
        set(value) {
            prefs.edit().putString(KEY_DEVICE_ID, value).apply()
        }

    var deviceToken: String
        get() = prefs.getString(KEY_DEVICE_TOKEN, "") ?: ""
        set(value) {
            prefs.edit().putString(KEY_DEVICE_TOKEN, value).apply()
        }

    var deviceName: String
        get() = prefs.getString(KEY_DEVICE_NAME, "") ?: ""
        set(value) {
            prefs.edit().putString(KEY_DEVICE_NAME, value).apply()
        }

    var policyLevel: String
        get() = prefs.getString(KEY_POLICY_LEVEL, "family") ?: "family"
        set(value) {
            prefs.edit().putString(KEY_POLICY_LEVEL, value).apply()
        }

    var policyVersion: Int
        get() = prefs.getInt(KEY_POLICY_VERSION, 0)
        set(value) {
            prefs.edit().putInt(KEY_POLICY_VERSION, value).apply()
        }

    var blockWhatsAppChannels: Boolean
        get() = prefs.getBoolean(KEY_BLOCK_WHATSAPP_CHANNELS, true)
        set(value) {
            prefs.edit().putBoolean(KEY_BLOCK_WHATSAPP_CHANNELS, value).apply()
        }

    var enforceSafeSearch: Boolean
        get() = prefs.getBoolean(KEY_ENFORCE_SAFE_SEARCH, true)
        set(value) {
            prefs.edit().putBoolean(KEY_ENFORCE_SAFE_SEARCH, value).apply()
        }

    var blockGoogleImages: Boolean
        get() = prefs.getBoolean(KEY_BLOCK_GOOGLE_IMAGES, false)
        set(value) {
            prefs.edit().putBoolean(KEY_BLOCK_GOOGLE_IMAGES, value).apply()
        }

    var blockedServices: Set<String>
        get() = prefs.getStringSet(KEY_BLOCKED_SERVICES, emptySet())?.toSet() ?: emptySet()
        set(value) {
            prefs.edit().putStringSet(KEY_BLOCKED_SERVICES, value.toSet()).apply()
        }

    var lockMode: String
        get() = prefs.getString(KEY_LOCK_MODE, "unlocked") ?: "unlocked"
        set(value) {
            prefs.edit().putString(KEY_LOCK_MODE, value).apply()
        }

    var lastSyncedAt: Long
        get() = prefs.getLong(KEY_LAST_SYNCED_AT, 0L)
        set(value) {
            prefs.edit().putLong(KEY_LAST_SYNCED_AT, value).apply()
        }

    var latestRequestStatus: String
        get() = prefs.getString(KEY_LATEST_REQUEST_STATUS, "") ?: ""
        set(value) {
            prefs.edit().putString(KEY_LATEST_REQUEST_STATUS, value).apply()
        }

    var latestRequestReason: String
        get() = prefs.getString(KEY_LATEST_REQUEST_REASON, "") ?: ""
        set(value) {
            prefs.edit().putString(KEY_LATEST_REQUEST_REASON, value).apply()
        }

    var channelGuardLabels: Set<String>
        get() {
            val stored = prefs.getStringSet(KEY_CHANNEL_GUARD_LABELS, null)
            return if (stored.isNullOrEmpty()) DEFAULT_CHANNEL_GUARD_LABELS else stored.toSet()
        }
        set(value) {
            if (value.isNotEmpty()) {
                prefs.edit().putStringSet(KEY_CHANNEL_GUARD_LABELS, value.toSet()).apply()
            }
        }

    var blockedDomains: Set<String>
        get() = prefs.getStringSet(KEY_BLOCKED_DOMAINS, emptySet())?.toSet() ?: emptySet()
        set(value) {
            prefs.edit().putStringSet(KEY_BLOCKED_DOMAINS, value.toSet()).apply()
        }

    var allowedDomains: Set<String>
        get() = prefs.getStringSet(KEY_ALLOWED_DOMAINS, emptySet())?.toSet() ?: emptySet()
        set(value) {
            prefs.edit().putStringSet(KEY_ALLOWED_DOMAINS, value.toSet()).apply()
        }

    var upstreamDns: List<String>
        get() {
            val raw = prefs.getString(KEY_UPSTREAM_DNS, null) ?: return DEFAULT_UPSTREAM_DNS
            val parsed = raw.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            return if (parsed.isEmpty()) DEFAULT_UPSTREAM_DNS else parsed
        }
        set(value) {
            if (value.isNotEmpty()) {
                prefs.edit().putString(KEY_UPSTREAM_DNS, value.joinToString(",")).apply()
            }
        }

    var blockedCount: Int
        get() = prefs.getInt(KEY_BLOCKED_COUNT, 0)
        set(value) {
            prefs.edit().putInt(KEY_BLOCKED_COUNT, value).apply()
        }

    var lastNotifiedVersionCode: Int
        get() = prefs.getInt(KEY_LAST_NOTIFIED_VERSION_CODE, 0)
        set(value) {
            prefs.edit().putInt(KEY_LAST_NOTIFIED_VERSION_CODE, value).apply()
        }

    var batteryConfirmedByUser: Boolean
        get() = prefs.getBoolean(KEY_BATTERY_CONFIRMED, false)
        set(value) {
            prefs.edit().putBoolean(KEY_BATTERY_CONFIRMED, value).apply()
        }

    var allowlistOnly: Boolean
        get() = prefs.getBoolean(KEY_ALLOWLIST_ONLY, policyLevel.equals("kosher", ignoreCase = true))
        set(value) {
            prefs.edit().putBoolean(KEY_ALLOWLIST_ONLY, value).apply()
        }

    var filteringMode: String
        get() = prefs.getString(KEY_FILTERING_MODE, "local_on_device")?.ifBlank { "local_on_device" }
            ?: "local_on_device"
        set(value) {
            prefs.edit().putString(KEY_FILTERING_MODE, value.ifBlank { "local_on_device" }).apply()
        }

    var customProxyUrl: String
        get() = prefs.getString(KEY_CUSTOM_PROXY_URL, "") ?: ""
        set(value) {
            prefs.edit().putString(KEY_CUSTOM_PROXY_URL, value.trim()).apply()
        }

    var blockedAppPackages: Set<String>
        get() = prefs.getStringSet(KEY_BLOCKED_APP_PACKAGES, emptySet())?.toSet() ?: emptySet()
        set(value) {
            prefs.edit().putStringSet(KEY_BLOCKED_APP_PACKAGES, value.toSet()).apply()
        }

    /** Explicit parent overrides ("Allow Always Wins") synced from the Dashboard. */
    var allowedAppPackages: Set<String>
        get() = prefs.getStringSet(KEY_ALLOWED_APP_PACKAGES, emptySet())?.toSet() ?: emptySet()
        set(value) {
            prefs.edit().putStringSet(KEY_ALLOWED_APP_PACKAGES, value.toSet()).apply()
        }

    var blockGoogleVideos: Boolean
        get() = prefs.getBoolean(KEY_BLOCK_GOOGLE_VIDEOS, policyLevel.equals("kosher", true) || policyLevel.equals("strict", true))
        set(value) {
            prefs.edit().putBoolean(KEY_BLOCK_GOOGLE_VIDEOS, value).apply()
        }

    var blockGoogleNews: Boolean
        get() = prefs.getBoolean(KEY_BLOCK_GOOGLE_NEWS, policyLevel.equals("kosher", true))
        set(value) {
            prefs.edit().putBoolean(KEY_BLOCK_GOOGLE_NEWS, value).apply()
        }

    var blockGoogleAiMode: Boolean
        get() = prefs.getBoolean(KEY_BLOCK_GOOGLE_AI_MODE, policyLevel.equals("kosher", true) || policyLevel.equals("strict", true))
        set(value) {
            prefs.edit().putBoolean(KEY_BLOCK_GOOGLE_AI_MODE, value).apply()
        }

    var blockGoogleShopping: Boolean
        get() = prefs.getBoolean(KEY_BLOCK_GOOGLE_SHOPPING, true)
        set(value) {
            prefs.edit().putBoolean(KEY_BLOCK_GOOGLE_SHOPPING, value).apply()
        }

    var hideAppStore: Boolean
        get() = prefs.getBoolean(KEY_HIDE_APP_STORE, false)
        set(value) {
            prefs.edit().putBoolean(KEY_HIDE_APP_STORE, value).apply()
        }

    var prominentDisclosureVpnAccepted: Boolean
        get() = prefs.getBoolean(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED, false)
        set(value) {
            prefs.edit().putBoolean(ProminentDisclosurePolicy.KEY_VPN_ACCEPTED, value).apply()
        }

    var prominentDisclosureAccessibilityAccepted: Boolean
        get() = prefs.getBoolean(ProminentDisclosurePolicy.KEY_ACCESSIBILITY_ACCEPTED, false)
        set(value) {
            prefs.edit().putBoolean(ProminentDisclosurePolicy.KEY_ACCESSIBILITY_ACCEPTED, value).apply()
        }

    fun disclosureConsentStore(): ProminentDisclosurePolicy.ConsentStore =
        object : ProminentDisclosurePolicy.ConsentStore {
            override fun isAccepted(key: String): Boolean = prefs.getBoolean(key, false)

            override fun markAccepted(key: String) {
                prefs.edit().putBoolean(key, true).apply()
            }
        }

    fun incrementBlockedCount() {
        prefs.edit().putInt(KEY_BLOCKED_COUNT, blockedCount + 1).apply()
    }

    val isPaired: Boolean
        get() = deviceToken.isNotBlank()

    fun savePairing(serverUrl: String, result: PairResult) {
        val now = System.currentTimeMillis()
        prefs.edit()
            .putString(KEY_SERVER_URL, ShomerApiClient.normalizeBaseUrl(serverUrl))
            .putString(KEY_DEVICE_ID, result.deviceId)
            .putString(KEY_DEVICE_TOKEN, result.deviceToken)
            .putString(KEY_DEVICE_NAME, result.deviceName)
            .putString(KEY_POLICY_LEVEL, result.policy.level)
            .putInt(KEY_POLICY_VERSION, result.policyVersion)
            .putBoolean(KEY_BLOCK_WHATSAPP_CHANNELS, result.policy.blockWhatsAppChannels)
            .putBoolean(KEY_ENFORCE_SAFE_SEARCH, result.policy.enforceSafeSearch)
            .putBoolean(KEY_BLOCK_GOOGLE_IMAGES, result.policy.blockGoogleImages)
            .putBoolean(KEY_HIDE_APP_STORE, result.policy.hideAppStore)
            .putStringSet(KEY_BLOCKED_SERVICES, result.policy.blockedServices.toSet())
            .putString(KEY_LOCK_MODE, result.policy.lockMode)
            .putString(KEY_FILTERING_MODE, result.policy.filteringMode)
            .putString(KEY_CUSTOM_PROXY_URL, result.policy.customProxyUrl ?: "")
            .putLong(KEY_LAST_SYNCED_AT, now)
            .remove(KEY_LATEST_REQUEST_STATUS)
            .remove(KEY_LATEST_REQUEST_REASON)
            .commit()
        org.shomer.android.ChannelGuardService.invalidatePolicyCache()
    }

    fun savePolicySync(result: PolicySyncResult) {
        val now = System.currentTimeMillis()
        val editor = prefs.edit()
            .putInt(KEY_POLICY_VERSION, result.policyVersion)
            .putString(KEY_POLICY_LEVEL, result.policy.level)
            .putBoolean(KEY_BLOCK_WHATSAPP_CHANNELS, result.policy.blockWhatsAppChannels)
            .putBoolean(KEY_ENFORCE_SAFE_SEARCH, result.policy.enforceSafeSearch)
            .putBoolean(KEY_BLOCK_GOOGLE_IMAGES, result.policy.blockGoogleImages)
            .putBoolean(KEY_HIDE_APP_STORE, result.policy.hideAppStore)
            .putStringSet(KEY_BLOCKED_SERVICES, result.policy.blockedServices.toSet())
            .putString(KEY_LOCK_MODE, result.policy.lockMode)
            .putString(KEY_FILTERING_MODE, result.policy.filteringMode)
            .putString(KEY_CUSTOM_PROXY_URL, result.policy.customProxyUrl ?: "")
            .putLong(KEY_LAST_SYNCED_AT, now)

        if (result.channelGuardLabels.isNotEmpty()) {
            editor.putStringSet(KEY_CHANNEL_GUARD_LABELS, result.channelGuardLabels.toSet())
        }
        editor.putStringSet(KEY_BLOCKED_DOMAINS, result.blockedDomains.toSet())
        editor.putStringSet(KEY_ALLOWED_DOMAINS, result.allowedDomains.toSet())
        editor.putBoolean(KEY_ALLOWLIST_ONLY, result.allowlistOnly)
        editor.putStringSet(KEY_BLOCKED_APP_PACKAGES, result.blockedAppPackages.toSet())
        editor.putStringSet(KEY_ALLOWED_APP_PACKAGES, result.allowedAppPackages.toSet())
        editor.putBoolean(KEY_BLOCK_GOOGLE_VIDEOS, result.blockGoogleVideos)
        editor.putBoolean(KEY_BLOCK_GOOGLE_NEWS, result.blockGoogleNews)
        editor.putBoolean(KEY_BLOCK_GOOGLE_AI_MODE, result.blockGoogleAiMode)
        editor.putBoolean(KEY_BLOCK_GOOGLE_SHOPPING, result.blockGoogleShopping)
        if (result.upstreamDns.isNotEmpty()) {
            editor.putString(KEY_UPSTREAM_DNS, result.upstreamDns.joinToString(","))
        }

        if (result.deviceId.isNotBlank()) {
            editor.putString(KEY_DEVICE_ID, result.deviceId)
        }
        if (result.latestRequest != null) {
            editor.putString(KEY_LATEST_REQUEST_STATUS, result.latestRequest.status)
            editor.putString(KEY_LATEST_REQUEST_REASON, result.latestRequest.reason)
        } else {
            editor.remove(KEY_LATEST_REQUEST_STATUS)
            editor.remove(KEY_LATEST_REQUEST_REASON)
        }
        // Synchronous commit() guarantees synced policy survives immediate HyperOS process kill
        editor.commit()
        org.shomer.android.ChannelGuardService.invalidatePolicyCache()
    }

    fun clearPairing() {
        val currentServer = serverUrl
        prefs.edit()
            .clear()
            .putString(KEY_SERVER_URL, currentServer)
            .commit()
        org.shomer.android.ChannelGuardService.invalidatePolicyCache()
    }

    /**
     * Debug/QA-only helper: on Android 14 when Device Owner is active, `adb shell am force-stop`
     * is ignored by the OS, leaving the in-memory SharedPreferences cache stale after external
     * `shared_prefs/shomer_protection_prefs.xml` provisioning. Re-reads the XML from disk into
     * the live SharedPreferences instance when `BuildConfig.DEBUG` is true and unpaired.
     */
    fun reloadFromDiskForDebugProvisioning(context: Context): Boolean {
        if (!BuildConfig.DEBUG || isPaired) return false
        val prefsFile = File(context.applicationInfo.dataDir, "shared_prefs/$PREFS_NAME.xml")
        if (!prefsFile.isFile || !prefsFile.canRead()) return false
        return try {
            val strings = LinkedHashMap<String, String>()
            val booleans = LinkedHashMap<String, Boolean>()
            val ints = LinkedHashMap<String, Int>()
            val longs = LinkedHashMap<String, Long>()
            val stringSets = LinkedHashMap<String, MutableSet<String>>()

            FileInputStream(prefsFile).use { fis ->
                val parser = Xml.newPullParser()
                parser.setInput(fis, "UTF-8")
                var currentSetName: String? = null
                var event = parser.eventType
                while (event != XmlPullParser.END_DOCUMENT) {
                    when (event) {
                        XmlPullParser.START_TAG -> {
                            val tag = parser.name
                            val name = parser.getAttributeValue(null, "name")
                            when (tag) {
                                "string" -> {
                                    val text = parser.nextText()
                                    if (currentSetName != null) {
                                        stringSets.getOrPut(currentSetName) { LinkedHashSet() }.add(text)
                                    } else if (!name.isNullOrBlank()) {
                                        strings[name] = text
                                    }
                                }
                                "boolean" -> {
                                    val v = parser.getAttributeValue(null, "value")
                                    if (!name.isNullOrBlank() && v != null) booleans[name] = v.toBoolean()
                                }
                                "int" -> {
                                    val v = parser.getAttributeValue(null, "value")?.toIntOrNull()
                                    if (!name.isNullOrBlank() && v != null) ints[name] = v
                                }
                                "long" -> {
                                    val v = parser.getAttributeValue(null, "value")?.toLongOrNull()
                                    if (!name.isNullOrBlank() && v != null) longs[name] = v
                                }
                                "set" -> {
                                    if (!name.isNullOrBlank()) {
                                        currentSetName = name
                                        stringSets.putIfAbsent(name, LinkedHashSet())
                                    }
                                }
                            }
                        }
                        XmlPullParser.END_TAG -> {
                            if (parser.name == "set") currentSetName = null
                        }
                    }
                    event = parser.next()
                }
            }

            if (strings[KEY_DEVICE_TOKEN].isNullOrBlank() || strings[KEY_DEVICE_ID].isNullOrBlank()) {
                return false
            }

            val editor = prefs.edit()
            for ((k, v) in strings) editor.putString(k, v)
            for ((k, v) in booleans) editor.putBoolean(k, v)
            for ((k, v) in ints) editor.putInt(k, v)
            for ((k, v) in longs) editor.putLong(k, v)
            for ((k, v) in stringSets) editor.putStringSet(k, v)
            editor.commit()
            isPaired
        } catch (_: Exception) {
            false
        }
    }
}
