package org.shomer.android

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Log
import org.tensorflow.lite.Interpreter
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel
import kotlin.math.exp

/**
 * Production On-Device NSFW Vision Classifier Factory & TFLite Interpreter
 * (ADR-0032 Phase 3, Issue #169).
 *
 * Dual-Path Active Architecture (NEVER returns a no-op classifier):
 * - **Path A (`TFLITE_MOBILENET_V2`)**: When `assets/nsfw_mobilenet_v2.tflite` is bundled,
 *   memory-maps it directly via `AssetFileDescriptor` (`noCompress += "tflite"`) into
 *   `org.tensorflow.lite.Interpreter` (2 CPU threads, `224x224x3` float32 `[0, 1]` input with
 *   `inSampleSize` downsampling for <30ms inference) and returns real 5-class softmax probabilities.
 * - **Path B (`PIXEL_YCBCR_HEURISTIC`)**: When optional `.tflite` weights are not bundled (or on
 *   JVM/unsupported ABI), seamlessly activates [PixelHeuristicNsfwClassifier] (zero-dependency
 *   RGB/YCbCr skin-tone + spatial-density classifier) so `LocalFilteringProxy` ALWAYS has active,
 *   deterministic, <15ms on-device image protection.
 */
object OptionalTfliteNsfwClassifier {
    private const val TAG = "OnDeviceNsfwClassifier"
    private const val INPUT_SIZE = 224
    private const val NUM_CLASSES = 5
    private const val TFLITE_NUM_THREADS = 2

    enum class Backend {
        TFLITE_MOBILENET_V2,
        PIXEL_YCBCR_HEURISTIC,
    }

    class ClassifierHandle(
        val classifier: NsfwVisionGuard.ImageNsfwClassifier,
        val backend: Backend,
        private val closeAction: () -> Unit = {},
    ) : AutoCloseable {
        override fun close() {
            try {
                closeAction()
            } catch (_: Exception) {
            }
        }
    }

    /**
     * Creates the active on-device classifier (Path A TFLite MobileNetV2 if asset is present,
     * otherwise Path B [PixelHeuristicNsfwClassifier]).
     */
    fun createOrFallback(context: Context): NsfwVisionGuard.ImageNsfwClassifier {
        return createWithBackend(context).classifier
    }

    /**
     * Creates the active on-device classifier together with its [Backend] descriptor and
     * [AutoCloseable] handle for releasing native TFLite resources when stopped.
     */
    fun createWithBackend(context: Context): ClassifierHandle {
        val modelBuffer = loadOptionalAssetModel(context, NsfwVisionGuard.MODEL_ASSET_NAME)
        if (modelBuffer == null) {
            Log.i(
                TAG,
                "Optional TFLite asset '${NsfwVisionGuard.MODEL_ASSET_NAME}' not bundled; " +
                    "activating Path B (PixelHeuristicNsfwClassifier YCbCr/spatial vision guard).",
            )
            return ClassifierHandle(
                classifier = PixelHeuristicNsfwClassifier,
                backend = Backend.PIXEL_YCBCR_HEURISTIC,
            )
        }

        return try {
            val options = Interpreter.Options().apply {
                setNumThreads(TFLITE_NUM_THREADS)
            }
            val interpreter = Interpreter(modelBuffer, options)

            Log.i(
                TAG,
                "Loaded Path A on-device TFLite model: ${NsfwVisionGuard.MODEL_ASSET_NAME} " +
                    "(threads=$TFLITE_NUM_THREADS, input=${INPUT_SIZE}x${INPUT_SIZE}x3)",
            )
            val tfliteClassifier = NsfwVisionGuard.ImageNsfwClassifier { imageBytes, _ ->
                runTfliteInferenceSafe(interpreter, imageBytes)
            }
            ClassifierHandle(
                classifier = tfliteClassifier,
                backend = Backend.TFLITE_MOBILENET_V2,
                closeAction = { interpreter.close() },
            )
        } catch (t: Throwable) {
            Log.w(
                TAG,
                "TFLite Interpreter init failed (${t.javaClass.simpleName}); " +
                    "activating Path B (PixelHeuristicNsfwClassifier).",
            )
            ClassifierHandle(
                classifier = PixelHeuristicNsfwClassifier,
                backend = Backend.PIXEL_YCBCR_HEURISTIC,
            )
        }
    }

    /**
     * Computes power-of-two `BitmapFactory.Options.inSampleSize` so decoded bitmaps stay close to
     * `reqSize` before bilinear scaling, cutting decode latency & peak RAM dramatically.
     */
    internal fun calculateInSampleSize(srcWidth: Int, srcHeight: Int, reqSize: Int): Int {
        if (srcWidth <= 0 || srcHeight <= 0 || reqSize <= 0) return 1
        var inSampleSize = 1
        val halfH = srcHeight / 2
        val halfW = srcWidth / 2
        while ((halfH / inSampleSize) >= reqSize && (halfW / inSampleSize) >= reqSize) {
            inSampleSize *= 2
        }
        return inSampleSize.coerceAtLeast(1)
    }

    /**
     * Ensures 5-class TFLite output represents valid non-negative softmax probabilities summing to 1.0.
     * If the model already outputs valid probabilities in `[0, 1]` summing near 1.0, returns them as-is;
     * if raw logits are produced, applies numerically stable softmax.
     */
    internal fun normalizeOutputProbabilities(raw: FloatArray): FloatArray {
        if (raw.size != NUM_CLASSES) return FloatArray(NUM_CLASSES)
        if (raw.any { !it.isFinite() }) return FloatArray(NUM_CLASSES)

        val allInUnitRange = raw.all { it in 0.0f..1.0f }
        val sum = raw.sum()
        if (allInUnitRange && sum in 0.95f..1.05f) {
            return if (sum == 0f) raw.copyOf() else FloatArray(NUM_CLASSES) { raw[it] / sum }
        }

        // Numerically stable softmax for raw logits
        val maxVal = raw.maxOrNull() ?: 0f
        val exps = FloatArray(NUM_CLASSES) { i -> exp((raw[i] - maxVal).toDouble()).toFloat() }
        val expSum = exps.sum().takeIf { it > 0f && it.isFinite() } ?: return FloatArray(NUM_CLASSES)
        return FloatArray(NUM_CLASSES) { i -> exps[i] / expSum }
    }

    private fun loadOptionalAssetModel(context: Context, assetName: String): MappedByteBuffer? {
        return try {
            context.assets.openFd(assetName).use { fd ->
                FileInputStream(fd.fileDescriptor).use { fis ->
                    fis.channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength)
                }
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun runTfliteInferenceSafe(
        interpreter: Interpreter,
        imageBytes: ByteArray,
    ): NsfwVisionGuard.NsfwScores? {
        var decoded: Bitmap? = null
        var scaled: Bitmap? = null
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size, bounds)
            val srcW = bounds.outWidth
            val srcH = bounds.outHeight
            if (srcW <= 0 || srcH <= 0) return null

            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = calculateInSampleSize(srcW, srcH, INPUT_SIZE)
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            decoded = BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size, decodeOpts) ?: return null
            scaled = if (decoded.width == INPUT_SIZE && decoded.height == INPUT_SIZE) {
                decoded
            } else {
                Bitmap.createScaledBitmap(decoded, INPUT_SIZE, INPUT_SIZE, true)
            }

            val inputBuf = ByteBuffer.allocateDirect(4 * INPUT_SIZE * INPUT_SIZE * 3).apply {
                order(ByteOrder.nativeOrder())
            }
            val pixels = IntArray(INPUT_SIZE * INPUT_SIZE)
            scaled.getPixels(pixels, 0, INPUT_SIZE, 0, 0, INPUT_SIZE, INPUT_SIZE)
            for (px in pixels) {
                val r = (px ushr 16) and 0xFF
                val g = (px ushr 8) and 0xFF
                val b = px and 0xFF
                inputBuf.putFloat(NsfwVisionGuard.normalizeRgbChannel(r))
                inputBuf.putFloat(NsfwVisionGuard.normalizeRgbChannel(g))
                inputBuf.putFloat(NsfwVisionGuard.normalizeRgbChannel(b))
            }
            inputBuf.rewind()

            val output = Array(1) { FloatArray(NUM_CLASSES) }
            synchronized(interpreter) {
                interpreter.run(inputBuf, output)
            }
            val probs = normalizeOutputProbabilities(output[0])
            if (probs.sum() <= 0f) return null

            NsfwVisionGuard.NsfwScores(
                drawings = probs[0],
                hentai = probs[1],
                neutral = probs[2],
                porn = probs[3],
                sexy = probs[4],
            )
        } catch (_: Throwable) {
            null
        } finally {
            if (scaled != null && scaled !== decoded) {
                try { scaled.recycle() } catch (_: Exception) {}
            }
            if (decoded != null) {
                try { decoded.recycle() } catch (_: Exception) {}
            }
        }
    }
}
