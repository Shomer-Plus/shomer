package org.shomer.android

/**
 * Pure Domain Policy & Cache for On-Device Offline TFLite NSFW Vision Guard (ADR-0032 Phase 3).
 *
 * Compatible with GantMan `nsfw_model` (MIT, MobileNetV2 1.4 quantized `.tflite`):
 * - 5 output classes in exact order: drawings, hentai, neutral, porn, sexy.
 * - Input tensor shape [1, 224, 224, 3] Float32 normalized to [0.0f, 1.0f] (pixel / 255.0f).
 * - Runs 100% on-device (0 cloud uploads, $0 recurring cost).
 */
object NsfwVisionGuard {
    const val MIN_INSPECT_BYTES = 4_096
    const val MIN_INSPECT_DIMENSION_PX = 64

    val BLOCKED_IMAGE_PLACEHOLDER_SVG: String =
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" rx="8" fill="#11161b"/><text x="60" y="44" fill="#64748b" font-family="sans-serif" font-size="11" text-anchor="middle">Shomer+ Filtered</text></svg>"""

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
        val normalized = host.trim().lowercase().trimEnd('.')
        if (normalized.isEmpty()) return false
        if (allowlistedHosts.any { allowed ->
                val a = allowed.trim().lowercase().trimEnd('.')
                normalized == a || normalized.endsWith(".$a")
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
