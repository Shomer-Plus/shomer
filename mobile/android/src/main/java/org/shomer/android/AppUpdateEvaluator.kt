package org.shomer.android

/**
 * Pure SOLID Update Evaluator for Shomer+ Android Progressive & Mandatory Updates (ADR-0019).
 * Zero Android framework imports so it runs fast in standard JVM JUnit tests.
 */
object AppUpdateEvaluator {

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
}
