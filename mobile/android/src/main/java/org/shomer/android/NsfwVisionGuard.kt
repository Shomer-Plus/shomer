package org.shomer.android

import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.Callable
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Pure Domain Policy, Pluggable Classifier Seam & Bounded Inference Engine for
 * On-Device Offline TFLite NSFW Vision Guard (ADR-0032 Phase 3, Issue #169).
 *
 * Compatible with GantMan `nsfw_model` (MIT, MobileNetV2 1.4 quantized `.tflite`):
 * - 5 output classes in exact order: drawings, hentai, neutral, porn, sexy.
 * - Input tensor shape [1, 224, 224, 3] Float32 normalized to [0.0f, 1.0f] (pixel / 255.0f).
 * - Runs 100% on-device (0 cloud uploads, $0 recurring cost).
 */
object NsfwVisionGuard {
    const val MIN_INSPECT_BYTES = 4_096
    const val MIN_INSPECT_DIMENSION_PX = 64
    const val MODEL_ASSET_NAME = "nsfw_mobilenet_v2.tflite"

    val BLOCKED_IMAGE_PLACEHOLDER_SVG: String =
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" rx="8" fill="#11161b"/><text x="60" y="44" fill="#64748b" font-family="sans-serif" font-size="11" text-anchor="middle">Shomer+ Filtered</text></svg>"""

    private val INSPECTABLE_MIME_TYPES: Set<String> = setOf(
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
    )

    private val HEX_CHARS = "0123456789abcdef".toCharArray()

    data class NsfwScores(
        val drawings: Float,
        val hentai: Float,
        val neutral: Float,
        val porn: Float,
        val sexy: Float,
    )

    enum class ProtectionTier {
        STRICT_OR_KOSHER,
        FAMILY,
        OFF,
    }

    data class VisionVerdict(
        val blocked: Boolean,
        val combinedUnsafeScore: Float,
        val reason: String,
    )

    data class InspectionOutcome(
        val blocked: Boolean,
        val fromCache: Boolean,
        val reason: String,
        val combinedUnsafeScore: Float = 0f,
    )

    /**
     * Pluggable on-device image classifier seam.
     * Implementations decode encoded bytes (`image/jpeg`, `image/png`, `image/webp`) and return
     * 5-class [NsfwScores], or `null` when optional `.tflite` weights are absent or decoding fails.
     */
    fun interface ImageNsfwClassifier {
        fun classify(imageBytes: ByteArray, contentType: String): NsfwScores?
    }

    /**
     * Safe zero-crash fallback classifier used whenever optional `.tflite` weights are not bundled.
     */
    val UnavailableClassifier: ImageNsfwClassifier = ImageNsfwClassifier { _, _ -> null }

    fun tierForPolicyLevel(level: String): ProtectionTier {
        return when (level.trim().lowercase(Locale.US)) {
            "kosher", "strict" -> ProtectionTier.STRICT_OR_KOSHER
            "family", "basic" -> ProtectionTier.FAMILY
            else -> ProtectionTier.OFF
        }
    }

    fun isInspectableImageContentType(contentType: String?): Boolean {
        if (contentType.isNullOrBlank()) return false
        val mime = contentType.substringBefore(';').trim().lowercase(Locale.US)
        return mime in INSPECTABLE_MIME_TYPES
    }

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(64)
        for (b in digest) {
            val v = b.toInt() and 0xFF
            sb.append(HEX_CHARS[v ushr 4])
            sb.append(HEX_CHARS[v and 0x0F])
        }
        return sb.toString()
    }

    /**
     * GantMan MobileNetV2 requires [0.0f, 1.0f] normalization (NO 127.5 mean subtraction).
     */
    fun normalizeRgbChannel(channel0To255: Int): Float {
        val clamped = channel0To255.coerceIn(0, 255)
        return clamped / 255.0f
    }

    /**
     * Decides whether an image response should be passed to TFLite inference.
     * Skips explicitly allowlisted hosts (e.g. dirshu.co.il) and tiny UI icons.
     */
    fun shouldInspectImage(
        host: String,
        contentLengthBytes: Int,
        widthPx: Int,
        heightPx: Int,
        allowlistedHosts: Set<String>,
    ): Boolean {
        val normalized = host.trim().lowercase(Locale.US).trimEnd('.')
        if (normalized.isEmpty()) return false
        if (allowlistedHosts.any { allowed ->
                val a = allowed.trim().lowercase(Locale.US).trimEnd('.')
                a.isNotEmpty() && (normalized == a || normalized.endsWith(".$a"))
            }
        ) {
            return false
        }
        if (contentLengthBytes in 1 until MIN_INSPECT_BYTES) return false
        if (widthPx in 1 until MIN_INSPECT_DIMENSION_PX || heightPx in 1 until MIN_INSPECT_DIMENSION_PX) {
            return false
        }
        return true
    }

    /**
     * Lightweight O(1) image header dimension sniffer for PNG, JPEG, and WebP so tiny UI icons
     * (< 64px) can be skipped before allocating bitmaps or scheduling TFLite inference.
     * Returns `null` if dimensions cannot be parsed.
     */
    fun extractImageDimensions(bytes: ByteArray, contentType: String? = null): Pair<Int, Int>? {
        if (bytes.size < 16) return null
        val mime = contentType?.substringBefore(';')?.trim()?.lowercase(Locale.US) ?: ""

        // PNG: 8-byte signature + IHDR chunk (width at 16..19, height at 20..23 big-endian)
        if (bytes.size >= 24 &&
            bytes[0] == 0x89.toByte() &&
            bytes[1] == 0x50.toByte() &&
            bytes[2] == 0x4E.toByte() &&
            bytes[3] == 0x47.toByte()
        ) {
            val w = readBe32(bytes, 16)
            val h = readBe32(bytes, 20)
            if (w > 0 && h > 0) return w to h
        }

        // JPEG: SOI (FF D8) followed by SOF0/SOF1/SOF2 marker
        if (bytes[0] == 0xFF.toByte() && bytes[1] == 0xD8.toByte()) {
            var pos = 2
            while (pos + 9 < bytes.size) {
                if (bytes[pos] != 0xFF.toByte()) {
                    pos++
                    continue
                }
                while (pos < bytes.size && bytes[pos] == 0xFF.toByte()) pos++
                if (pos >= bytes.size) break
                val marker = bytes[pos++].toInt() and 0xFF
                if (marker == 0xD9 || marker == 0xDA) break // EOI or SOS
                if (marker in 0xD0..0xD7 || marker == 0x01) continue
                if (pos + 2 > bytes.size) break
                val segLen = readBe16(bytes, pos)
                if (segLen < 2 || pos + segLen > bytes.size) break
                if (marker == 0xC0 || marker == 0xC1 || marker == 0xC2) {
                    if (pos + 7 <= bytes.size) {
                        val h = readBe16(bytes, pos + 3)
                        val w = readBe16(bytes, pos + 5)
                        if (w > 0 && h > 0) return w to h
                    }
                    break
                }
                pos += segLen
            }
        }

        // WebP: RIFF....WEBP followed by VP8 / VP8L / VP8X
        if ((mime.isEmpty() || mime == "image/webp") &&
            bytes.size >= 30 &&
            bytes[0] == 'R'.code.toByte() && bytes[1] == 'I'.code.toByte() &&
            bytes[2] == 'F'.code.toByte() && bytes[3] == 'F'.code.toByte() &&
            bytes[8] == 'W'.code.toByte() && bytes[9] == 'E'.code.toByte() &&
            bytes[10] == 'B'.code.toByte() && bytes[11] == 'P'.code.toByte()
        ) {
            val chunk = String(bytes, 12, 4, Charsets.US_ASCII)
            when (chunk) {
                "VP8X" -> {
                    val w = 1 + readLe24(bytes, 24)
                    val h = 1 + readLe24(bytes, 27)
                    if (w > 0 && h > 0) return w to h
                }
                "VP8 " -> {
                    if (bytes[23] == 0x9D.toByte() && bytes[24] == 0x01.toByte() && bytes[25] == 0x2A.toByte()) {
                        val w = readLe16(bytes, 26) and 0x3FFF
                        val h = readLe16(bytes, 28) and 0x3FFF
                        if (w > 0 && h > 0) return w to h
                    }
                }
                "VP8L" -> {
                    if (bytes[20] == 0x2F.toByte()) {
                        val bits = readLe32(bytes, 21)
                        val w = (bits and 0x3FFF) + 1
                        val h = ((bits ushr 14) and 0x3FFF) + 1
                        if (w > 0 && h > 0) return w to h
                    }
                }
            }
        }

        return null
    }

    fun evaluateScores(scores: NsfwScores, tier: ProtectionTier): VisionVerdict {
        val hardUnsafe = scores.porn + scores.hentai
        val totalUnsafe = hardUnsafe + scores.sexy

        return when (tier) {
            ProtectionTier.OFF -> VisionVerdict(false, totalUnsafe, "disabled")
            ProtectionTier.STRICT_OR_KOSHER -> {
                val blocked = totalUnsafe >= 0.45f
                VisionVerdict(
                    blocked = blocked,
                    combinedUnsafeScore = totalUnsafe,
                    reason = if (blocked) "strict_nsfw_threshold" else "safe",
                )
            }
            ProtectionTier.FAMILY -> {
                val blocked = hardUnsafe >= 0.55f || scores.sexy >= 0.75f
                VisionVerdict(
                    blocked = blocked,
                    combinedUnsafeScore = totalUnsafe,
                    reason = if (blocked) "family_nsfw_threshold" else "safe",
                )
            }
        }
    }

    private fun readBe16(b: ByteArray, o: Int): Int =
        ((b[o].toInt() and 0xFF) shl 8) or (b[o + 1].toInt() and 0xFF)

    private fun readBe32(b: ByteArray, o: Int): Int =
        ((b[o].toInt() and 0xFF) shl 24) or
            ((b[o + 1].toInt() and 0xFF) shl 16) or
            ((b[o + 2].toInt() and 0xFF) shl 8) or
            (b[o + 3].toInt() and 0xFF)

    private fun readLe16(b: ByteArray, o: Int): Int =
        (b[o].toInt() and 0xFF) or ((b[o + 1].toInt() and 0xFF) shl 8)

    private fun readLe24(b: ByteArray, o: Int): Int =
        (b[o].toInt() and 0xFF) or
            ((b[o + 1].toInt() and 0xFF) shl 8) or
            ((b[o + 2].toInt() and 0xFF) shl 16)

    private fun readLe32(b: ByteArray, o: Int): Int =
        (b[o].toInt() and 0xFF) or
            ((b[o + 1].toInt() and 0xFF) shl 8) or
            ((b[o + 2].toInt() and 0xFF) shl 16) or
            ((b[o + 3].toInt() and 0xFF) shl 24)
}

/**
 * Bounded LRU cache mapping image content SHA-256 -> boolean blocked verdict
 * so repeated thumbnails/assets resolve in 0ms without re-running TFLite.
 */
class NsfwVerdictCache(private val maxEntries: Int = 512) {
    private val map = object : LinkedHashMap<String, Boolean>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Boolean>?): Boolean {
            return size > maxEntries
        }
    }

    @Synchronized
    fun get(sha256: String): Boolean? = map[sha256]

    @Synchronized
    fun put(sha256: String, blocked: Boolean) {
        map[sha256] = blocked
    }

    @Synchronized
    fun size(): Int = map.size
}

/**
 * Bounded-concurrency, LRU-cached NSFW vision inspection coordinator wired into [LocalFilteringProxy].
 *
 * Guarantees:
 * - Strictly bounded worker pool (default 2 daemon threads + bounded queue) so heavy image pages
 *   never OOM or starve Chrome's local proxy.
 * - Zero crashes on missing `.tflite` weights, malformed images, classifier exceptions, or queue saturation
 *   (graceful fail-open fallback).
 * - Per-tier SHA-256 LRU verdict caching for 0ms repeat resolution.
 */
class NsfwVisionEngine(
    private val classifier: NsfwVisionGuard.ImageNsfwClassifier = NsfwVisionGuard.UnavailableClassifier,
    private val cache: NsfwVerdictCache = NsfwVerdictCache(maxEntries = 512),
    maxConcurrentInferences: Int = 2,
    maxQueuedInferences: Int = 16,
    private val inferenceTimeoutMs: Long = 1_500L,
) : AutoCloseable {
    private val threadCounter = AtomicInteger(1)
    private val boundedThreads = maxConcurrentInferences.coerceAtLeast(1)
    private val executor = ThreadPoolExecutor(
        boundedThreads,
        boundedThreads,
        30L,
        TimeUnit.SECONDS,
        ArrayBlockingQueue(maxQueuedInferences.coerceAtLeast(1)),
        ThreadFactory { runnable ->
            Thread(runnable, "ShomerNsfwVision-${threadCounter.getAndIncrement()}").apply {
                isDaemon = true
            }
        },
        ThreadPoolExecutor.AbortPolicy(),
    )

    fun inspectImage(
        host: String,
        contentType: String?,
        imageBytes: ByteArray,
        tier: NsfwVisionGuard.ProtectionTier,
        allowlistedHosts: Set<String> = emptySet(),
        refererHost: String? = null,
    ): NsfwVisionGuard.InspectionOutcome {
        if (tier == NsfwVisionGuard.ProtectionTier.OFF) {
            return NsfwVisionGuard.InspectionOutcome(blocked = false, fromCache = false, reason = "disabled")
        }
        if (imageBytes.isEmpty()) {
            return NsfwVisionGuard.InspectionOutcome(blocked = false, fromCache = false, reason = "empty_body")
        }
        if (!NsfwVisionGuard.isInspectableImageContentType(contentType)) {
            return NsfwVisionGuard.InspectionOutcome(
                blocked = false,
                fromCache = false,
                reason = "unsupported_content_type",
            )
        }
        if (!refererHost.isNullOrBlank() && HtmlDomSanitizer.isHostAllowlisted(refererHost, allowlistedHosts)) {
            return NsfwVisionGuard.InspectionOutcome(
                blocked = false,
                fromCache = false,
                reason = "allowlisted_referer",
            )
        }

        val dims = NsfwVisionGuard.extractImageDimensions(imageBytes, contentType)
        val widthPx = dims?.first ?: 0
        val heightPx = dims?.second ?: 0
        if (!NsfwVisionGuard.shouldInspectImage(host, imageBytes.size, widthPx, heightPx, allowlistedHosts)) {
            return NsfwVisionGuard.InspectionOutcome(
                blocked = false,
                fromCache = false,
                reason = "skipped_policy",
            )
        }

        val cacheKey = "${tier.name}:${NsfwVisionGuard.sha256Hex(imageBytes)}"
        cache.get(cacheKey)?.let { cachedBlocked ->
            return NsfwVisionGuard.InspectionOutcome(
                blocked = cachedBlocked,
                fromCache = true,
                reason = if (cachedBlocked) "cache_hit_blocked" else "cache_hit_safe",
            )
        }

        val mime = contentType!!.substringBefore(';').trim().lowercase(Locale.US)
        val scores = try {
            if (executor.isShutdown) {
                null
            } else {
                val future = executor.submit(Callable { classifier.classify(imageBytes, mime) })
                try {
                    future.get(inferenceTimeoutMs, TimeUnit.MILLISECONDS)
                } catch (_: Throwable) {
                    future.cancel(true)
                    null
                }
            }
        } catch (_: Throwable) {
            null
        } ?: return NsfwVisionGuard.InspectionOutcome(
            blocked = false,
            fromCache = false,
            reason = "classifier_unavailable",
        )

        val verdict = NsfwVisionGuard.evaluateScores(scores, tier)
        cache.put(cacheKey, verdict.blocked)
        return NsfwVisionGuard.InspectionOutcome(
            blocked = verdict.blocked,
            fromCache = false,
            reason = verdict.reason,
            combinedUnsafeScore = verdict.combinedUnsafeScore,
        )
    }

    fun cacheSize(): Int = cache.size()

    override fun close() {
        try {
            executor.shutdownNow()
        } catch (_: Exception) {
        }
    }
}
