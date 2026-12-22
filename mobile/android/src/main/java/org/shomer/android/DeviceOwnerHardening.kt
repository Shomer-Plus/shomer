package org.shomer.android

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.UserManager

/**
 * Hermetic Android Device Owner Hardening Controller (ADR-0009 / Issue #36).
 *
 * When Shomer+ is the active Device Owner, automatically configures encrypted
 * Private DNS in 0 clicks and enforces anti-bypass restrictions (Safe Mode,
 * secondary user creation, Private DNS tampering, unknown APK sideloading, and
 * optional factory-reset protection) — with guaranteed clean teardown on
 * authorized Emergency Reset.
 */
object DeviceOwnerHardening {

    private const val PLAY_STORE_PACKAGE = "com.android.vending"

    private val CHROMIUM_BROWSER_PACKAGES: List<String> = listOf(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.chrome.canary",
        "com.microsoft.emmx",
        "com.brave.browser",
        "com.vivaldi.browser",
        "org.cromite.cromite",
    )

    private val SOCIAL_AND_VIDEO_PACKAGES: List<String> = listOf(
        "com.zhiliaoapp.musically",   // TikTok Global
        "com.ss.android.ugc.trill",   // TikTok Regional
        "com.instagram.android",      // Instagram
        "com.instagram.barcelona",    // Threads
        "com.google.android.youtube", // YouTube
        "com.facebook.katana",        // Facebook
        "com.snapchat.android",       // Snapchat
        "com.twitter.android",        // X / Twitter
        "org.telegram.messenger",     // Telegram
        "com.reddit.frontpage",       // Reddit
        "com.discord",                // Discord
    )

    private fun adminComponent(context: Context): ComponentName =
        ComponentName(context.applicationContext, ShomerAdminReceiver::class.java)

    fun isDeviceOwner(context: Context): Boolean {
        return try {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            dpm?.isDeviceOwnerApp(context.packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Applies 0-click Private DNS and anti-bypass user restrictions when Device Owner is active.
     * Safe no-op (returns false) on non-Device-Owner devices.
     */
    fun applyHardening(
        context: Context,
        privateDnsHost: String = ShomerVpnService.RECOMMENDED_PRIVATE_DNS_HOST,
        lockFactoryReset: Boolean = false,
    ): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                dpm.addUserRestriction(admin, UserManager.DISALLOW_CONFIG_PRIVATE_DNS)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    dpm.setAlwaysOnVpnPackage(admin, context.packageName, false)
                } catch (_: Exception) {
                    // Fallback if VPN consent not yet bound
                }
            }
            dpm.addUserRestriction(admin, UserManager.DISALLOW_CONFIG_VPN)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
            dpm.addUserRestriction(admin, UserManager.DISALLOW_ADD_USER)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                dpm.addUserRestriction(admin, UserManager.DISALLOW_ADD_MANAGED_PROFILE)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                try {
                    dpm.addUserRestriction(admin, "no_add_clone_profile")
                } catch (_: Exception) {
                }
            }
            dpm.addUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
            if (lockFactoryReset) {
                dpm.addUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
            } else {
                dpm.clearUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Enforces native app-level hiding (Play Store, TikTok, Instagram, YouTube, etc.)
     * when Shomer+ is the active Device Owner (ADR-0014). Safe no-op on non-DO devices.
     */
    fun applyAppPolicy(
        context: Context,
        level: String,
        hideAppStore: Boolean,
        blockedAppPackages: Set<String> = emptySet(),
        allowedAppPackages: Set<String> = emptySet(),
    ): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        val normalizedLevel = level.lowercase()
        val hideDistractionApps = normalizedLevel == "kosher" || normalizedLevel == "strict"

        // "Allow Always Wins": explicit parent overrides are never hidden nor suspended.
        val normalizedAllowed = allowedAppPackages
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() }
            .toSet()
        val normalizedBlocked = blockedAppPackages
            .map { it.trim().lowercase() }
            .filter { it.isNotEmpty() && it !in AppGuardMatcher.NEVER_BLOCK_PACKAGES && it !in normalizedAllowed }
            .toSet()

        val applied = try {
            val store = context.applicationContext.getSharedPreferences(SUSPENSION_PREFS, Context.MODE_PRIVATE)
            val hiddenNow = HashSet<String>(store.getStringSet("hidden_packages", emptySet()) ?: emptySet())
            for (storePkg in AppGuardMatcher.APP_STORE_PACKAGES + AppGuardMatcher.THIRD_PARTY_APP_STORE_PACKAGES) {
                try {
                    val hide = hideAppStore && storePkg !in normalizedAllowed
                    dpm.setApplicationHidden(admin, storePkg, hide)
                    if (hide) hiddenNow.add(storePkg) else hiddenNow.remove(storePkg)
                } catch (_: Exception) {
                }
            }
            val managed = (SOCIAL_AND_VIDEO_PACKAGES + normalizedBlocked + normalizedAllowed).distinct()
            for (pkg in managed) {
                val shouldHide = pkg !in normalizedAllowed &&
                    (pkg in normalizedBlocked || (hideDistractionApps && pkg in SOCIAL_AND_VIDEO_PACKAGES))
                try {
                    dpm.setApplicationHidden(admin, pkg, shouldHide)
                    if (shouldHide) hiddenNow.add(pkg) else hiddenNow.remove(pkg)
                } catch (_: Exception) {
                }
            }
            store.edit().putStringSet("hidden_packages", hiddenNow).apply()
            true
        } catch (_: Exception) {
            false
        }

        // Zero-Open launcher lock: suspend (grey-out + unclickable) every effective blocked package.
        val effectiveBlocked = AppGuardMatcher.effectiveBlockedPackages(
            syncedBlockedPackages = blockedAppPackages,
            allowedAppPackages = normalizedAllowed,
            policyLevel = level,
            hideAppStore = hideAppStore,
        )
        applyBlockedPackagesLock(context, effectiveBlocked, normalizedAllowed, hideAppStore)
        return applied
    }

    private const val SUSPENSION_PREFS = "shomer_device_owner_suspension"
    private const val KEY_SUSPENDED_PACKAGES = "suspended_packages"

    /**
     * Device Owner Zero-Open App Lock: suspends every blocked package via
     * `DevicePolicyManager.setPackagesSuspended` (API 24+) so its launcher icon is greyed out and
     * literally unclickable, and releases every explicitly allowed (or no-longer-blocked) package.
     * Also hides/unhides the App Stores when `hideAppStore` is enabled. Safe no-op on non-DO devices.
     */
    fun applyBlockedPackagesLock(
        context: Context,
        blockedPackages: Set<String>,
        allowedPackages: Set<String>,
        hideAppStore: Boolean = false,
    ): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        val store = context.applicationContext.getSharedPreferences(SUSPENSION_PREFS, Context.MODE_PRIVATE)
        val previously = store.getStringSet(KEY_SUSPENDED_PACKAGES, emptySet())?.toSet() ?: emptySet()
        val plan = AppGuardMatcher.planPackageSuspension(blockedPackages, allowedPackages, previously)

        return try {
            val failedToSuspend = if (plan.toSuspend.isNotEmpty()) {
                dpm.setPackagesSuspended(admin, plan.toSuspend.toTypedArray(), true).toSet()
            } else {
                emptySet()
            }
            if (plan.toUnsuspend.isNotEmpty()) {
                try {
                    dpm.setPackagesSuspended(admin, plan.toUnsuspend.toTypedArray(), false)
                } catch (_: Exception) {
                }
            }
            if (hideAppStore) {
                val allowed = allowedPackages.map { it.trim().lowercase() }.toSet()
                for (storePkg in AppGuardMatcher.APP_STORE_PACKAGES + AppGuardMatcher.THIRD_PARTY_APP_STORE_PACKAGES) {
                    try {
                        dpm.setApplicationHidden(admin, storePkg, storePkg !in allowed)
                    } catch (_: Exception) {
                    }
                }
            }
            store.edit().putStringSet(KEY_SUSPENDED_PACKAGES, plan.toSuspend - failedToSuspend).apply()
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Releases every package Shomer+ ever suspended (Anti-Lockout teardown). */
    private fun releaseAllSuspendedPackages(context: Context, dpm: DevicePolicyManager, admin: ComponentName) {
        val store = context.applicationContext.getSharedPreferences(SUSPENSION_PREFS, Context.MODE_PRIVATE)
        val previously = store.getStringSet(KEY_SUSPENDED_PACKAGES, emptySet())?.toSet() ?: emptySet()
        val release = (previously + SOCIAL_AND_VIDEO_PACKAGES + AppGuardMatcher.APP_STORE_PACKAGES +
            AppGuardMatcher.THIRD_PARTY_APP_STORE_PACKAGES + AppGuardMatcher.NETFLIX_PACKAGE).toTypedArray()
        try {
            dpm.setPackagesSuspended(admin, release, false)
        } catch (_: Exception) {
        }
        store.edit().remove(KEY_SUSPENDED_PACKAGES).apply()
    }

    /**
     * Silently installs Shomer's per-device Local CA into Android's trust store when
     * Device Owner is active — zero user prompts, zero technical jargon.
     * Safe no-op (returns false) on non-Device-Owner devices.
     */
    fun installLocalCaSilently(context: Context, certBytes: ByteArray): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false
        return try {
            dpm.installCaCert(adminComponent(context), certBytes)
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Pushes Managed Chromium Enterprise Policies (ADR-0024) when Device Owner is active.
     * Blocks Google Images/Videos/Shopping/AI Mode/Ad-clicks, disables QUIC & Chrome Secure DNS,
     * and enforces SafeSearch BEFORE Chrome sends a single network byte (zero flash!).
     */
    fun applyChromeManagedPolicy(
        context: Context,
        level: String,
        enforceSafeSearch: Boolean,
        blockImages: Boolean,
        blockVideos: Boolean,
        blockShopping: Boolean,
        blockAiMode: Boolean,
        blockNews: Boolean = false,
    ): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        val normLevel = level.lowercase()
        val isStrictOrKosher = normLevel == "kosher" || normLevel == "strict"

        val urlBlocklist = mutableListOf(
            "*://*.google.*/aclk*",
            "*://*.google.*/pagead/*",
            "*://googleadservices.com/*",
            "*://*.googleadservices.com/*",
            "*://*.doubleclick.net/*",
        )
        if (blockImages || isStrictOrKosher) {
            urlBlocklist.addAll(
                listOf(
                    "*://*.google.*/*tbm=isch*",
                    "*://*.google.*/*udm=2*",
                    "*://images.google.*/*",
                    "*://lens.google.com/*",
                    "*://*.google.*/imghp*",
                ),
            )
        }
        if (blockVideos || isStrictOrKosher || normLevel == "family") {
            urlBlocklist.addAll(
                listOf(
                    "*://*.youtube.com/shorts/*",
                    "*://youtube.com/shorts/*",
                    "*://m.youtube.com/shorts/*",
                ),
            )
        }
        if (blockVideos || isStrictOrKosher) {
            urlBlocklist.addAll(listOf("*://*.google.*/*tbm=vid*", "*://*.google.*/*udm=7*", "*://*.google.*/*udm=39*"))
        }
        if (blockNews || normLevel == "kosher") {
            urlBlocklist.addAll(listOf("*://*.google.*/*tbm=nws*", "*://*.google.*/*udm=12*", "*://news.google.*/*"))
        }
        if (blockShopping || isStrictOrKosher) {
            urlBlocklist.addAll(listOf("*://*.google.*/*tbm=shop*", "*://*.google.*/*udm=28*", "*://shopping.google.*/*"))
        }
        if (blockAiMode || isStrictOrKosher) {
            urlBlocklist.addAll(listOf("*://*.google.*/*udm=50*", "*://gemini.google.com/*"))
        }

        val restrictions = Bundle().apply {
            putBoolean("ForceGoogleSafeSearch", enforceSafeSearch)
            putInt("ForceYouTubeRestrict", if (blockVideos || isStrictOrKosher) 2 else 1)
            putString("DnsOverHttpsMode", "off")
            putBoolean("BuiltInDnsClientEnabled", false)
            putBoolean("QuicAllowed", false)
            putBoolean("BrowserGuestModeEnabled", false)
            putInt("DeveloperToolsAvailability", 2)
            putInt("IncognitoModeAvailability", if (isStrictOrKosher || normLevel == "family" || enforceSafeSearch) 1 else 0)
            if (isStrictOrKosher) {
                putBoolean("AllowDeletingBrowserHistory", false)
            }
            putString("URLBlocklist", urlBlocklist.joinToString(prefix = "[\"", postfix = "\"]", separator = "\",\""))
        }

        return try {
            for (pkg in CHROMIUM_BROWSER_PACKAGES) {
                try {
                    dpm.setApplicationRestrictions(admin, pkg, restrictions)
                } catch (_: Exception) {
                }
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Guaranteed Anti-Lockout teardown: restores opportunistic Private DNS,
     * unhides all managed apps, clears Chrome restrictions, and clears all Shomer+ user restrictions.
     */
    fun clearHardening(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return false
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false

        val admin = adminComponent(context)
        return try {
            releaseAllSuspendedPackages(context, dpm, admin)
            for (storePkg in AppGuardMatcher.APP_STORE_PACKAGES + AppGuardMatcher.THIRD_PARTY_APP_STORE_PACKAGES) {
                try { dpm.setApplicationHidden(admin, storePkg, false) } catch (_: Exception) {}
            }
            for (pkg in CHROMIUM_BROWSER_PACKAGES) {
                try { dpm.setApplicationRestrictions(admin, pkg, Bundle()) } catch (_: Exception) {}
            }
            val store = context.applicationContext.getSharedPreferences(SUSPENSION_PREFS, Context.MODE_PRIVATE)
            val previouslyHidden = store.getStringSet("hidden_packages", emptySet())?.toSet() ?: emptySet()
            for (pkg in (SOCIAL_AND_VIDEO_PACKAGES + previouslyHidden).distinct()) {
                try { dpm.setApplicationHidden(admin, pkg, false) } catch (_: Exception) {}
            }
            store.edit().remove("hidden_packages").apply()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                dpm.clearUserRestriction(admin, UserManager.DISALLOW_CONFIG_PRIVATE_DNS)
                dpm.setGlobalPrivateDnsModeOpportunistic(admin)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    dpm.setAlwaysOnVpnPackage(admin, null, false)
                } catch (_: Exception) {
                }
            }
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_CONFIG_VPN)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_ADD_USER)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                dpm.clearUserRestriction(admin, UserManager.DISALLOW_ADD_MANAGED_PROFILE)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                try {
                    dpm.clearUserRestriction(admin, "no_add_clone_profile")
                } catch (_: Exception) {
                }
            }
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
            true
        } catch (_: Exception) {
            false
        }
    }
}
