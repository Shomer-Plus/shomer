package org.shomer.android

import java.net.URL

/**
 * Pure SOLID Update Evaluator for Shomer+ Android Progressive & Mandatory Updates (ADR-0019).
 * Zero Android framework imports so it runs fast in standard JVM JUnit tests.
 */
object AppUpdateEvaluator {

    const val MIN_VALID_APK_BYTES: Long = 100_000L

    enum class Status {
        UP_TO_DATE,
        OPTIONAL_UPDATE,
        MANDATORY_UPDATE,
    }

    data class Manifest(
        val latestVersionCode: Int,
        val minRequiredVersionCode: Int,
        val latestVersionName: String,
        val standardApkUrl: String,
        val enterpriseApkUrl: String,
        val releaseNotesHe: String,
        val releaseNotesEn: String,
    )

    data class Decision(
        val status: Status,
        val latestVersionCode: Int,
        val latestVersionName: String,
        val apkUrl: String,
        val releaseNotesHe: String,
        val releaseNotesEn: String,
    )

    fun evaluate(
        currentVersionCode: Int,
        isEnterpriseFlavor: Boolean,
        manifest: Manifest,
    ): Decision {
        val status = when {
            currentVersionCode < manifest.minRequiredVersionCode -> Status.MANDATORY_UPDATE
            currentVersionCode < manifest.latestVersionCode -> Status.OPTIONAL_UPDATE
            else -> Status.UP_TO_DATE
        }
        val url = if (isEnterpriseFlavor && manifest.enterpriseApkUrl.isNotBlank()) {
            manifest.enterpriseApkUrl
        } else {
            manifest.standardApkUrl
        }
        return Decision(
            status = status,
            latestVersionCode = manifest.latestVersionCode,
            latestVersionName = manifest.latestVersionName,
            apkUrl = url,
            releaseNotesHe = manifest.releaseNotesHe,
            releaseNotesEn = manifest.releaseNotesEn,
        )
    }

    /**
     * Resolves absolute or relative HTTP redirect `Location` headers safely against `currentUrl`.
     */
    fun resolveRedirectUrl(currentUrl: String, location: String): String {
        val trimmed = location.trim()
        require(trimmed.isNotEmpty()) { "Redirect Location header is blank" }
        return URL(URL(currentUrl), trimmed).toString()
    }

    /**
     * Validates that a downloaded APK meets the minimum size threshold and begins with the
     * ZIP/APK local file header magic bytes (`PK\x03\x04`) — rejects HTML error pages / captive portals.
     */
    fun isValidApkHeader(headerBytes: ByteArray, fileSizeBytes: Long): Boolean {
        if (fileSizeBytes < MIN_VALID_APK_BYTES) return false
        if (headerBytes.size < 4) return false
        return headerBytes[0] == 0x50.toByte() &&
            headerBytes[1] == 0x4B.toByte() &&
            headerBytes[2] == 0x03.toByte() &&
            headerBytes[3] == 0x04.toByte()
    }
}
