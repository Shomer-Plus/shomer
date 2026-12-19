package org.shomer.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdateEvaluatorTest {

    private val sampleManifest = AppUpdateEvaluator.Manifest(
        latestVersionCode = 12,
        minRequiredVersionCode = 10,
        latestVersionName = "0.3.0",
        standardApkUrl = "https://example.com/shomer-standard.apk",
        enterpriseApkUrl = "https://example.com/shomer-release.apk",
        releaseNotesHe = "שיפורי יציבות",
        releaseNotesEn = "Stability improvements",
    )

    @Test
    fun returnsUpToDateWhenCurrentEqualsOrExceedsLatest() {
        val d1 = AppUpdateEvaluator.evaluate(12, isEnterpriseFlavor = false, sampleManifest)
        assertEquals(AppUpdateEvaluator.Status.UP_TO_DATE, d1.status)

        val d2 = AppUpdateEvaluator.evaluate(15, isEnterpriseFlavor = false, sampleManifest)
        assertEquals(AppUpdateEvaluator.Status.UP_TO_DATE, d2.status)
    }

    @Test
    fun returnsOptionalUpdateWhenBetweenMinRequiredAndLatest() {
        val d10 = AppUpdateEvaluator.evaluate(10, isEnterpriseFlavor = false, sampleManifest)
        assertEquals(AppUpdateEvaluator.Status.OPTIONAL_UPDATE, d10.status)

        val d11 = AppUpdateEvaluator.evaluate(11, isEnterpriseFlavor = false, sampleManifest)
        assertEquals(AppUpdateEvaluator.Status.OPTIONAL_UPDATE, d11.status)
    }

    @Test
    fun returnsMandatoryUpdateWhenBelowMinRequired() {
        val d9 = AppUpdateEvaluator.evaluate(9, isEnterpriseFlavor = false, sampleManifest)
        assertEquals(AppUpdateEvaluator.Status.MANDATORY_UPDATE, d9.status)
    }

    @Test
    fun selectsFlavorSpecificApkUrl() {
        val std = AppUpdateEvaluator.evaluate(10, isEnterpriseFlavor = false, sampleManifest)
        assertEquals("https://example.com/shomer-standard.apk", std.apkUrl)

        val ent = AppUpdateEvaluator.evaluate(10, isEnterpriseFlavor = true, sampleManifest)
        assertEquals("https://example.com/shomer-release.apk", ent.apkUrl)
    }

    @Test
    fun resolvesAbsoluteAndRelativeRedirectUrls() {
        assertEquals(
            "https://cdn.example.com/releases/shomer.apk",
            AppUpdateEvaluator.resolveRedirectUrl(
                "https://shomer-plus.onrender.com/download/android",
                "https://cdn.example.com/releases/shomer.apk",
            ),
        )
        assertEquals(
            "https://shomer-plus.onrender.com/downloads/shomer-release.apk",
            AppUpdateEvaluator.resolveRedirectUrl(
                "https://shomer-plus.onrender.com/api/download",
                "/downloads/shomer-release.apk",
            ),
        )
    }

    @Test
    fun validatesApkZipHeaderAndMinimumSize() {
        val zipMagic = byteArrayOf(0x50, 0x4B, 0x03, 0x04)
        val htmlMagic = "<!DO".toByteArray()

        assertTrue(AppUpdateEvaluator.isValidApkHeader(zipMagic, 500_000L))
        assertFalse(AppUpdateEvaluator.isValidApkHeader(zipMagic, 50_000L))
        assertFalse(AppUpdateEvaluator.isValidApkHeader(htmlMagic, 500_000L))
        assertFalse(AppUpdateEvaluator.isValidApkHeader(byteArrayOf(0x50, 0x4B), 500_000L))
    }
}
