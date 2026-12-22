package org.shomer.protection

import org.json.JSONArray
import org.json.JSONObject
import org.shomer.android.AppUpdateEvaluator
import java.io.BufferedReader
import java.io.InputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

data class ShomerPolicy(
    val level: String = "family",
    val profilePreset: String = "custom",
    val blockWhatsAppChannels: Boolean = true,
    val enforceSafeSearch: Boolean = true,
    val hideAppStore: Boolean = false,
    val blockGoogleImages: Boolean = false,
    val allowRemoteUninstall: Boolean = false,
    val lockMode: String = "unlocked",
    val delayHours: Int = 24,
    val allowedAppIds: List<String> = emptyList(),
    val enabledCategories: List<String> = emptyList(),
    val blockedServices: List<String> = emptyList(),
    val filteringMode: String = "local_on_device",
    val customProxyUrl: String? = null,
)

data class PairResult(
    val deviceId: String,
    val deviceName: String,
    val deviceToken: String,
    val policyVersion: Int,
    val policy: ShomerPolicy,
    val familyName: String? = null,
)

data class UnlockRequestSummary(
    val id: String,
    val status: String,
    val reason: String,
    val createdAt: String,
    val resolvedAt: String?,
)

data class PolicySyncResult(
    val deviceId: String,
    val policyVersion: Int,
    val policy: ShomerPolicy,
    val latestRequest: UnlockRequestSummary?,
    val channelGuardLabels: List<String> = emptyList(),
    val blockedDomains: List<String> = emptyList(),
    val allowedDomains: List<String> = emptyList(),
    val upstreamDns: List<String> = emptyList(),
    val allowlistOnly: Boolean = false,
    val blockedAppPackages: List<String> = emptyList(),
    /** Explicit parent overrides ("Allow Always Wins"): these packages are NEVER blocked on-device. */
    val allowedAppPackages: List<String> = emptyList(),
    val blockGoogleVideos: Boolean = false,
    val blockGoogleNews: Boolean = false,
    val blockGoogleAiMode: Boolean = false,
    val blockGoogleShopping: Boolean = true,
)

class ShomerApiException(
    message: String,
    val statusCode: Int,
    val errorCode: String? = null,
) : Exception(message)

/**
 * Lightweight HTTP client for the Shomer Control Plane (`/api/sync` endpoints).
 * Uses standard `java.net.HttpURLConnection` + `org.json.JSONObject` with zero extra dependencies.
 */
object ShomerApiClient {
    private const val CONNECT_TIMEOUT_MS = 12_000
    private const val READ_TIMEOUT_MS = 15_000

    fun normalizeBaseUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim().trimEnd('/')
        if (trimmed.isEmpty()) return ShomerPrefs.DEFAULT_SERVER_URL
        return if (trimmed.startsWith("http://", ignoreCase = true) ||
            trimmed.startsWith("https://", ignoreCase = true)
        ) {
            trimmed
        } else {
            "https://$trimmed"
        }
    }

    /**
     * `POST /api/sync/pair`
     * Pairs an Android device using a one-time pairing code (`SHMR-XXXX`).
     */
    fun pairWithCode(serverUrl: String, code: String): PairResult {
        val normalizedCode = code.trim().uppercase()
        if (normalizedCode.isEmpty()) {
            throw ShomerApiException("Pairing code is required.", 400, "PAIRING_CODE_REQUIRED")
        }
        val payload = JSONObject().apply {
            put("code", normalizedCode)
        }
        val response = executeJsonRequest(
            method = "POST",
            url = "${normalizeBaseUrl(serverUrl)}/api/sync/pair",
            body = payload,
            bearerToken = null,
        )
        return parsePairResult(response)
    }

    /**
     * `POST /api/sync/login-pair`
     * Authenticates with family email/password and immediately pairs this Android device.
     */
    fun loginAndPair(
        serverUrl: String,
        email: String,
        password: String,
        deviceName: String,
    ): PairResult {
        val trimmedEmail = email.trim()
        if (trimmedEmail.isEmpty() || password.isEmpty()) {
            throw ShomerApiException("Email and password are required.", 400, "INVALID_CREDENTIALS")
        }
        val payload = JSONObject().apply {
            put("email", trimmedEmail)
            put("password", password)
            put("deviceName", deviceName.trim().ifEmpty { "Android Device" })
            put("platform", "android")
        }
        val response = executeJsonRequest(
            method = "POST",
            url = "${normalizeBaseUrl(serverUrl)}/api/sync/login-pair",
            body = payload,
            bearerToken = null,
        )
        return parsePairResult(response)
    }

    /**
     * `GET /api/sync/policy`
     * Fetches the latest policy and unlock request status for this paired device.
     */
    fun fetchPolicy(serverUrl: String, deviceToken: String): PolicySyncResult {
        val token = deviceToken.trim()
        if (token.isEmpty()) {
            throw ShomerApiException("Missing device token.", 401, "MISSING_TOKEN")
        }
        val response = executeJsonRequest(
            method = "GET",
            url = "${normalizeBaseUrl(serverUrl)}/api/sync/policy",
            body = null,
            bearerToken = token,
        )
        return parsePolicySyncResult(response)
    }

    /**
     * `PATCH /api/sync/policy`
     * Applies an unlocked in-app policy update from the device and returns the new effective filter.
     */
    fun patchPolicy(serverUrl: String, deviceToken: String, patch: JSONObject): PolicySyncResult {
        val token = deviceToken.trim()
        if (token.isEmpty()) {
            throw ShomerApiException("Missing device token.", 401, "MISSING_TOKEN")
        }
        val response = executeJsonRequest(
            method = "PATCH",
            url = "${normalizeBaseUrl(serverUrl)}/api/sync/policy",
            body = patch,
            bearerToken = token,
        )
        return parsePolicySyncResult(response)
    }

    private fun parsePolicySyncResult(response: JSONObject): PolicySyncResult {
        val deviceId = response.optString("deviceId", "")
        val policyVersion = response.optInt("policyVersion", 1)
        val policy = parsePolicy(response.optJSONObject("policy"))
        val latestRequest = parseUnlockRequest(response.optJSONObject("latestRequest"))
        val selectorsObj = response.optJSONObject("channelGuardSelectors")
        val channelGuardLabels = parseStringArray(selectorsObj?.optJSONArray("blockedLabels"))
        val dnsFilterObj = response.optJSONObject("effectiveDnsFilter")
        val blockedDomains = parseStringArray(dnsFilterObj?.optJSONArray("blockedDomains"))
        val allowedDomains = parseStringArray(dnsFilterObj?.optJSONArray("allowedDomains"))
        val upstreamDns = parseStringArray(dnsFilterObj?.optJSONArray("upstreamDns"))
        val allowlistOnly = dnsFilterObj?.optBoolean("allowlistOnly", policy.level.equals("kosher", ignoreCase = true)) ?: false
        val blockedAppPackages = parseStringArray(response.optJSONArray("blockedAppPackages"))
        val allowedAppPackages = parseStringArray(
            response.optJSONArray("allowedAppPackages")
                ?: response.optJSONObject("policy")?.optJSONArray("allowedAppPackages"),
        )
        val isStrictOrKosher = policy.level.equals("kosher", true) || policy.level.equals("strict", true)
        val isKosher = policy.level.equals("kosher", true)
        val googleTabsObj = response.optJSONObject("googleTabGuard")
        val blockGoogleVideos = googleTabsObj?.optBoolean("blockVideos", isStrictOrKosher) ?: isStrictOrKosher
        val blockGoogleNews = googleTabsObj?.optBoolean("blockNews", isKosher) ?: isKosher
        val blockGoogleAiMode = googleTabsObj?.optBoolean("blockAiMode", isStrictOrKosher) ?: isStrictOrKosher
        val blockGoogleShopping = googleTabsObj?.optBoolean("blockShopping", true) ?: true
        return PolicySyncResult(
            deviceId = deviceId,
            policyVersion = policyVersion,
            policy = policy,
            latestRequest = latestRequest,
            channelGuardLabels = channelGuardLabels,
            blockedDomains = blockedDomains,
            allowedDomains = allowedDomains,
            upstreamDns = upstreamDns,
            allowlistOnly = allowlistOnly,
            blockedAppPackages = blockedAppPackages,
            allowedAppPackages = allowedAppPackages,
            blockGoogleVideos = blockGoogleVideos,
            blockGoogleNews = blockGoogleNews,
            blockGoogleAiMode = blockGoogleAiMode,
            blockGoogleShopping = blockGoogleShopping,
        )
    }

    /**
     * `GET /api/version`
     * Fetches the latest Android release manifest for progressive / mandatory in-app updates.
     */
    fun fetchAndroidUpdateManifest(serverUrl: String): AppUpdateEvaluator.Manifest? {
        val response = executeJsonRequest(
            method = "GET",
            url = "${normalizeBaseUrl(serverUrl)}/api/version?t=${System.currentTimeMillis()}",
            body = null,
            bearerToken = null,
        )
        val androidObj = response.optJSONObject("android") ?: return null
        val latestCode = androidObj.optInt("latestVersionCode", 0)
        if (latestCode <= 0) return null
        return AppUpdateEvaluator.Manifest(
            latestVersionCode = latestCode,
            minRequiredVersionCode = androidObj.optInt("minRequiredVersionCode", 0),
            latestVersionName = androidObj.optString("latestVersionName", "").ifBlank { "0.2.0" },
            standardApkUrl = androidObj.optString("standardApkUrl", ""),
            enterpriseApkUrl = androidObj.optString("enterpriseApkUrl", ""),
            releaseNotesHe = androidObj.optString("releaseNotesHe", ""),
            releaseNotesEn = androidObj.optString("releaseNotesEn", ""),
        )
    }

    /**
     * `POST /api/sync/requests`
     * Submits an unlock / policy change request to the family guardian.
     */
    fun submitUnlockRequest(
        serverUrl: String,
        deviceToken: String,
        reason: String,
    ): UnlockRequestSummary {
        val token = deviceToken.trim()
        if (token.isEmpty()) {
            throw ShomerApiException("Missing device token.", 401, "MISSING_TOKEN")
        }
        val payload = JSONObject().apply {
            put("reason", reason.trim().ifEmpty { "Policy change request" })
        }
        val response = executeJsonRequest(
            method = "POST",
            url = "${normalizeBaseUrl(serverUrl)}/api/sync/requests",
            body = payload,
            bearerToken = token,
        )
        val reqObj = response.optJSONObject("request") ?: response
        return parseUnlockRequest(reqObj)
            ?: UnlockRequestSummary(
                id = "",
                status = "pending",
                reason = reason.trim(),
                createdAt = "",
                resolvedAt = null,
            )
    }

    private fun executeJsonRequest(
        method: String,
        url: String,
        body: JSONObject?,
        bearerToken: String?,
    ): JSONObject {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            useCaches = false
            setRequestProperty("Accept", "application/json")
            if (!bearerToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
        }

        try {
            if (body != null) {
                OutputStreamWriter(conn.outputStream, StandardCharsets.UTF_8).use { writer ->
                    writer.write(body.toString())
                    writer.flush()
                }
            }

            val statusCode = conn.responseCode
            val stream = if (statusCode in 200..299) conn.inputStream else conn.errorStream
            val rawText = readStream(stream)
            val json = parseJsonOrNull(rawText)

            if (statusCode !in 200..299) {
                val errorMessage = json?.optString("error")?.takeIf { it.isNotBlank() }
                    ?: "Server returned HTTP $statusCode"
                val errorCode = json?.optString("code")?.takeIf { it.isNotBlank() }
                throw ShomerApiException(errorMessage, statusCode, errorCode)
            }

            return json ?: JSONObject()
        } finally {
            conn.disconnect()
        }
    }

    private fun readStream(stream: InputStream?): String {
        if (stream == null) return ""
        return BufferedReader(InputStreamReader(stream, StandardCharsets.UTF_8)).use { reader ->
            val sb = StringBuilder()
            var line = reader.readLine()
            while (line != null) {
                sb.append(line)
                line = reader.readLine()
            }
            sb.toString()
        }
    }

    private fun parseJsonOrNull(raw: String): JSONObject? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        return try {
            JSONObject(trimmed)
        } catch (_: Exception) {
            null
        }
    }

    private fun parsePairResult(json: JSONObject): PairResult {
        val deviceObj = json.optJSONObject("device")
        val deviceId = deviceObj?.optString("id")?.takeIf { it.isNotBlank() }
            ?: json.optString("deviceId", "")
        val deviceName = deviceObj?.optString("name")?.takeIf { it.isNotBlank() }
            ?: json.optString("deviceName", "Android Device")
        val deviceToken = json.optString("deviceToken", "")
        if (deviceToken.isBlank()) {
            throw ShomerApiException("Server response did not include a device token.", 500, "INVALID_RESPONSE")
        }
        val policyVersion = deviceObj?.optInt("policyVersion", 1)
            ?: json.optInt("policyVersion", 1)
        val policyObj = deviceObj?.optJSONObject("policy") ?: json.optJSONObject("policy")
        val familyName = json.optString("familyName", "").takeIf { it.isNotBlank() }

        return PairResult(
            deviceId = deviceId,
            deviceName = deviceName,
            deviceToken = deviceToken,
            policyVersion = policyVersion,
            policy = parsePolicy(policyObj),
            familyName = familyName,
        )
    }

    private fun parsePolicy(obj: JSONObject?): ShomerPolicy {
        if (obj == null) return ShomerPolicy()
        return ShomerPolicy(
            level = obj.optString("level", "family").ifBlank { "family" },
            profilePreset = obj.optString("profilePreset", "custom").ifBlank { "custom" },
            blockWhatsAppChannels = obj.optBoolean("blockWhatsAppChannels", true),
            enforceSafeSearch = obj.optBoolean("enforceSafeSearch", true),
            hideAppStore = obj.optBoolean("hideAppStore", false),
            blockGoogleImages = obj.optBoolean("blockGoogleImages", false),
            allowRemoteUninstall = obj.optBoolean("allowRemoteUninstall", false),
            lockMode = obj.optString("lockMode", "unlocked").ifBlank { "unlocked" },
            delayHours = obj.optInt("delayHours", 24),
            allowedAppIds = parseStringArray(obj.optJSONArray("allowedAppIds")),
            enabledCategories = parseStringArray(obj.optJSONArray("enabledCategories")),
            blockedServices = parseStringArray(obj.optJSONArray("blockedServices")),
            filteringMode = obj.optString("filteringMode", "local_on_device").ifBlank { "local_on_device" },
            customProxyUrl = if (obj.isNull("customProxyUrl")) null else obj.optString("customProxyUrl", "").ifBlank { null },
        )
    }

    private fun parseUnlockRequest(obj: JSONObject?): UnlockRequestSummary? {
        if (obj == null) return null
        val id = obj.optString("id", "")
        val status = obj.optString("status", "")
        if (id.isBlank() && status.isBlank()) return null
        val resolvedAt = if (obj.isNull("resolvedAt")) null else obj.optString("resolvedAt", "").ifBlank { null }
        return UnlockRequestSummary(
            id = id,
            status = status.ifBlank { "pending" },
            reason = obj.optString("reason", ""),
            createdAt = obj.optString("createdAt", ""),
            resolvedAt = resolvedAt,
        )
    }

    private fun parseStringArray(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val list = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.optString(i, "")
            if (item.isNotBlank()) list.add(item)
        }
        return list
    }
}
