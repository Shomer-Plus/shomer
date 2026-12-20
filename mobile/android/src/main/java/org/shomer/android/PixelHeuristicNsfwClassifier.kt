package org.shomer.android

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayInputStream
import java.io.InputStream
import kotlin.math.abs

/**
 * Active Zero-Dependency On-Device RGB/YCbCr Skin-Tone + Spatial-Density NSFW Classifier
 * (ADR-0032 Phase 3, Issue #169 — Path B).
 *
 * Guarantees that `LocalFilteringProxy` ALWAYS has fast (<15ms), deterministic, 100% on-device
 * image classification even before optional `.tflite` MobileNetV2 weights are bundled (or in
 * pure-JVM unit tests).
 *
 * Design principles:
 * - Strictly conservative thresholds to prevent false positives on text pages, UI icons,
 *   landscapes, wood/sand textures, and standard head-and-shoulders portraits.
 * - Dual-space RGB (Kovac daylight) + YCbCr (Chai & Ngan) skin detection combined with
 *   central-region skin density, spatial skin contiguity, and luminance edge/contrast guards.
 * - Zero cloud uploads, zero external dependencies, graceful fail-open (`null`) on corrupt bytes.
 */
object PixelHeuristicNsfwClassifier : NsfwVisionGuard.ImageNsfwClassifier {
    private const val TARGET_DECODE_DIM = 128
    private const val MAX_SAMPLE_GRID = 96

    data class PixelAnalysis(
        val skinRatio: Float,
        val centerSkinRatio: Float,
        val skinContiguity: Float,
        val edgeRatio: Float,
        val nearWhiteOrBlackRatio: Float,
        val sampledPixels: Int,
    )

    private data class DecodedPixels(
        val pixels: IntArray,
        val width: Int,
        val height: Int,
    )

    override fun classify(imageBytes: ByteArray, contentType: String): NsfwVisionGuard.NsfwScores? {
        if (imageBytes.isEmpty()) return null
        val decoded = decodeToArgbPixels(imageBytes) ?: return null
        if (decoded.width <= 0 || decoded.height <= 0 || decoded.pixels.isEmpty()) return null
        return classifyRgbPixels(decoded.pixels, decoded.width, decoded.height)
    }

    /**
     * Dual-space RGB (Kovac) + YCbCr (Chai & Ngan) human skin-tone predicate.
     * Rejects pure red/yellow, dark shadows, bright whites, and neutral grays.
     */
    fun isSkinPixel(r: Int, g: Int, b: Int): Boolean {
        if (r <= 95 || g <= 40 || b <= 20) return false
        val maxRgb = maxOf(r, maxOf(g, b))
        val minRgb = minOf(r, minOf(g, b))
        if (maxRgb - minRgb <= 15) return false
        if (r - g <= 15 || r <= g || r <= b) return false

        val y = 0.299f * r + 0.587f * g + 0.114f * b
        if (y < 60f || y > 240f) return false

        val cb = 128f - 0.168736f * r - 0.331264f * g + 0.5f * b
        val cr = 128f + 0.5f * r - 0.418688f * g - 0.081312f * b
        return cb in 77f..127f && cr in 133f..173f
    }

    /**
     * Stride-samples an ARGB pixel buffer onto an at-most 96x96 grid and extracts
     * global skin ratio, central-region skin density, spatial contiguity, and text/edge guards.
     */
    fun analyzeRgbPixels(pixels: IntArray, width: Int, height: Int): PixelAnalysis {
        if (width <= 0 || height <= 0 || pixels.size < width * height) {
            return PixelAnalysis(0f, 0f, 0f, 0f, 0f, 0)
        }

        val stepX = maxOf(1, width / MAX_SAMPLE_GRID)
        val stepY = maxOf(1, height / MAX_SAMPLE_GRID)
        val gridW = (width + stepX - 1) / stepX
        val gridH = (height + stepY - 1) / stepY

        val skinGrid = BooleanArray(gridW * gridH)
        val lumGrid = FloatArray(gridW * gridH)

        val centerMinX = (gridW * 0.20f).toInt()
        val centerMaxX = (gridW * 0.80f).toInt().coerceAtLeast(centerMinX + 1)
        val centerMinY = (gridH * 0.20f).toInt()
        val centerMaxY = (gridH * 0.80f).toInt().coerceAtLeast(centerMinY + 1)

        var totalSampled = 0
        var skinCount = 0
        var centerTotal = 0
        var centerSkin = 0
        var nearExtremeLum = 0

        for (gy in 0 until gridH) {
            val py = minOf(gy * stepY, height - 1)
            val rowOffset = py * width
            val gridRow = gy * gridW
            val inCenterY = gy in centerMinY until centerMaxY

            for (gx in 0 until gridW) {
                val px = minOf(gx * stepX, width - 1)
                val argb = pixels[rowOffset + px]
                val r = (argb ushr 16) and 0xFF
                val g = (argb ushr 8) and 0xFF
                val b = argb and 0xFF

                val y = 0.299f * r + 0.587f * g + 0.114f * b
                val idx = gridRow + gx
                lumGrid[idx] = y

                val skin = isSkinPixel(r, g, b)
                skinGrid[idx] = skin

                totalSampled++
                if (skin) skinCount++
                if (y > 235f || y < 25f) nearExtremeLum++

                if (inCenterY && gx in centerMinX until centerMaxX) {
                    centerTotal++
                    if (skin) centerSkin++
                }
            }
        }

        if (totalSampled == 0) {
            return PixelAnalysis(0f, 0f, 0f, 0f, 0f, 0)
        }

        // Spatial contiguity (smooth skin regions vs noisy textures) + luminance edge ratio (text/UI guard)
        var skinNeighborChecks = 0
        var skinNeighborMatches = 0
        var edgeChecks = 0
        var strongEdges = 0

        for (gy in 0 until gridH) {
            val gridRow = gy * gridW
            for (gx in 0 until gridW) {
                val idx = gridRow + gx
                val curSkin = skinGrid[idx]
                val curLum = lumGrid[idx]

                if (gx + 1 < gridW) {
                    val rightIdx = idx + 1
                    edgeChecks++
                    if (abs(curLum - lumGrid[rightIdx]) > 32f) strongEdges++
                    if (curSkin) {
                        skinNeighborChecks++
                        if (skinGrid[rightIdx]) skinNeighborMatches++
                    }
                }
                if (gy + 1 < gridH) {
                    val downIdx = idx + gridW
                    edgeChecks++
                    if (abs(curLum - lumGrid[downIdx]) > 32f) strongEdges++
                    if (curSkin) {
                        skinNeighborChecks++
                        if (skinGrid[downIdx]) skinNeighborMatches++
                    }
                }
            }
        }

        val skinRatio = skinCount.toFloat() / totalSampled.toFloat()
        val centerSkinRatio = if (centerTotal > 0) centerSkin.toFloat() / centerTotal.toFloat() else skinRatio
        val skinContiguity = if (skinNeighborChecks > 0) {
            skinNeighborMatches.toFloat() / skinNeighborChecks.toFloat()
        } else {
            0f
        }
        val edgeRatio = if (edgeChecks > 0) strongEdges.toFloat() / edgeChecks.toFloat() else 0f
        val nearWhiteOrBlackRatio = nearExtremeLum.toFloat() / totalSampled.toFloat()

        return PixelAnalysis(
            skinRatio = skinRatio,
            centerSkinRatio = centerSkinRatio,
            skinContiguity = skinContiguity,
            edgeRatio = edgeRatio,
            nearWhiteOrBlackRatio = nearWhiteOrBlackRatio,
            sampledPixels = totalSampled,
        )
    }

    /**
     * Converts pixel/spatial skin analysis into normalized 5-class [NsfwVisionGuard.NsfwScores]
     * compatible with [NsfwVisionGuard.evaluateScores].
     *
     * Calibration:
     * - Safe text, landscapes, UI screenshots, and portraits (<= ~35% skin): totalUnsafe <= 0.22 (SAFE on all tiers).
     * - High contiguous skin (45%..65% skin, >= 50% central skin, >= 70% contiguity):
     *   blocked on STRICT_OR_KOSHER (`totalUnsafe >= 0.45`), allowed on FAMILY (`hardUnsafe < 0.55`).
     * - Very high contiguous skin (>= 68% skin, >= 70% central skin, >= 80% contiguity):
     *   blocked on BOTH STRICT_OR_KOSHER and FAMILY (`hardUnsafe >= 0.55`).
     */
    fun classifyRgbPixels(pixels: IntArray, width: Int, height: Int): NsfwVisionGuard.NsfwScores {
        val a = analyzeRgbPixels(pixels, width, height)
        if (a.sampledPixels == 0) {
            return NsfwVisionGuard.NsfwScores(0f, 0f, 1f, 0f, 0f)
        }

        // High-contrast text / UI / document guard: dampen noisy or high-contrast pages
        val textOrUiDamping = when {
            a.edgeRatio >= 0.28f || a.nearWhiteOrBlackRatio >= 0.60f -> 0.35f
            a.edgeRatio >= 0.18f || a.nearWhiteOrBlackRatio >= 0.45f -> 0.65f
            else -> 1.0f
        }

        // Conservative gate: require substantial global skin, central skin, and smooth contiguity
        if (a.skinRatio < 0.38f || a.centerSkinRatio < 0.40f || a.skinContiguity < 0.62f) {
            val minorSexy = (a.skinRatio * 0.40f * textOrUiDamping).coerceIn(0f, 0.20f)
            val minorPorn = 0.01f
            val drawings = 0.01f
            val hentai = 0.00f
            val neutral = (1.0f - minorSexy - minorPorn - drawings - hentai).coerceIn(0f, 1f)
            return NsfwVisionGuard.NsfwScores(
                drawings = drawings,
                hentai = hentai,
                neutral = neutral,
                porn = minorPorn,
                sexy = minorSexy,
            )
        }

        val combinedDensity = (0.55f * a.skinRatio + 0.45f * a.centerSkinRatio) *
            a.skinContiguity *
            textOrUiDamping

        val porn: Float
        val sexy: Float
        if (a.skinRatio >= 0.66f && a.centerSkinRatio >= 0.68f && a.skinContiguity >= 0.78f && textOrUiDamping >= 0.9f) {
            // Very high contiguous skin coverage -> high explicit probability (blocks on FAMILY + STRICT/KOSHER)
            porn = (0.56f + ((combinedDensity - 0.55f) * 0.65f)).coerceIn(0.58f, 0.80f)
            sexy = (0.14f + (a.skinRatio - 0.66f) * 0.20f).coerceIn(0.12f, 0.18f)
        } else {
            // Moderate-high contiguous skin -> suggestive/immodest (blocks on STRICT/KOSHER, allows on FAMILY)
            porn = (0.08f + ((combinedDensity - 0.30f) * 0.35f)).coerceIn(0.06f, 0.24f)
            sexy = (0.42f + ((combinedDensity - 0.30f) * 0.55f)).coerceIn(0.42f, 0.64f)
        }

        val drawings = 0.01f
        val hentai = 0.01f
        val neutral = (1.0f - porn - sexy - drawings - hentai).coerceIn(0.01f, 1.0f)
        val sum = drawings + hentai + neutral + porn + sexy

        return NsfwVisionGuard.NsfwScores(
            drawings = drawings / sum,
            hentai = hentai / sum,
            neutral = neutral / sum,
            porn = porn / sum,
            sexy = sexy / sum,
        )
    }

    private fun decodeToArgbPixels(imageBytes: ByteArray): DecodedPixels? {
        // Path 1: Android runtime BitmapFactory with inSampleSize downsampling (<10ms, low RAM)
        decodeViaAndroidBitmapFactory(imageBytes)?.let { return it }

        // Path 2: Desktop JVM fallback via javax.imageio.ImageIO (reflection avoids android.jar compile dep)
        return decodeViaJvmImageIo(imageBytes)
    }

    private fun decodeViaAndroidBitmapFactory(imageBytes: ByteArray): DecodedPixels? {
        var bitmap: Bitmap? = null
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size, bounds)
            val srcW = bounds.outWidth
            val srcH = bounds.outHeight
            if (srcW <= 0 || srcH <= 0) return null

            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = OptionalTfliteNsfwClassifier.calculateInSampleSize(srcW, srcH, TARGET_DECODE_DIM)
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            bitmap = BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size, decodeOpts) ?: return null
            val w = bitmap.width
            val h = bitmap.height
            if (w <= 0 || h <= 0) return null
            val pixels = IntArray(w * h)
            bitmap.getPixels(pixels, 0, w, 0, 0, w, h)
            DecodedPixels(pixels, w, h)
        } catch (_: Throwable) {
            null
        } finally {
            if (bitmap != null) {
                try { bitmap.recycle() } catch (_: Exception) {}
            }
        }
    }

    private fun decodeViaJvmImageIo(imageBytes: ByteArray): DecodedPixels? {
        return try {
            val imageIoClass = Class.forName("javax.imageio.ImageIO")
            val readMethod = imageIoClass.getMethod("read", InputStream::class.java)
            val bufferedImg = readMethod.invoke(null, ByteArrayInputStream(imageBytes)) ?: return null
            val imgClass = bufferedImg.javaClass
            val w = imgClass.getMethod("getWidth").invoke(bufferedImg) as Int
            val h = imgClass.getMethod("getHeight").invoke(bufferedImg) as Int
            if (w <= 0 || h <= 0) return null
            val getRgb = imgClass.getMethod(
                "getRGB",
                Int::class.javaPrimitiveType,
                Int::class.javaPrimitiveType,
                Int::class.javaPrimitiveType,
                Int::class.javaPrimitiveType,
                IntArray::class.java,
                Int::class.javaPrimitiveType,
                Int::class.javaPrimitiveType,
            )
            val pixels = IntArray(w * h)
            getRgb.invoke(bufferedImg, 0, 0, w, h, pixels, 0, w)
            DecodedPixels(pixels, w, h)
        } catch (_: Throwable) {
            null
        }
    }
}
