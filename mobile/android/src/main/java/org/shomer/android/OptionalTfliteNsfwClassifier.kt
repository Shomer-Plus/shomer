package org.shomer.android

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Log
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel

/**
 * Optional Android Asset TFLite NSFW Classifier Loader (ADR-0032 Phase 3, Issue #169).
 *
 * Gracefully checks for `assets/nsfw_mobilenet_v2.tflite` and optional TensorFlow Lite runtime.
 * Whenever the optional `.tflite` weights asset or TFLite runtime is absent, returns
 * [NsfwVisionGuard.UnavailableClassifier] with zero crashes so the proxy continues uninterrupted.
 */
object OptionalTfliteNsfwClassifier {
    private const val TAG = "OptionalTfliteNsfw"
    private const val INPUT_SIZE = 224
    private const val NUM_CLASSES = 5

    fun createOrFallback(context: Context): NsfwVisionGuard.ImageNsfwClassifier {
        val modelBuffer = loadOptionalAssetModel(context, NsfwVisionGuard.MODEL_ASSET_NAME)
            ?: return NsfwVisionGuard.UnavailableClassifier

        return try {
            val interpreterClass = Class.forName("org.tensorflow.lite.Interpreter")
            val ctor = interpreterClass.getConstructor(ByteBuffer::class.java)
            val interpreter = ctor.newInstance(modelBuffer)
            val runMethod = interpreterClass.getMethod("run", Any::class.java, Any::class.java)

            Log.i(TAG, "Loaded optional on-device TFLite model: ${NsfwVisionGuard.MODEL_ASSET_NAME}")
            NsfwVisionGuard.ImageNsfwClassifier { imageBytes, _ ->
                runInferenceSafe(interpreter, runMethod, imageBytes)
            }
        } catch (t: Throwable) {
            Log.d(TAG, "Optional TFLite runtime unavailable (${t.javaClass.simpleName}); using graceful fallback.")
            NsfwVisionGuard.UnavailableClassifier
        }
    }

    private fun loadOptionalAssetModel(context: Context, assetName: String): MappedByteBuffer? {
        return try {
            context.assets.openFd(assetName).use { fd ->
                FileInputStream(fd.fileDescriptor).use { fis ->
                    fis.channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength)
                }
            }
        } catch (_: Throwable) {
            // Optional weights asset not bundled — graceful no-op fallback
            null
        }
    }

    private fun runInferenceSafe(
        interpreter: Any,
        runMethod: java.lang.reflect.Method,
        imageBytes: ByteArray,
    ): NsfwVisionGuard.NsfwScores? {
        var decoded: Bitmap? = null
        var scaled: Bitmap? = null
        return try {
            decoded = BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size) ?: return null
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
                val r = (px shr 16) and 0xFF
                val g = (px shr 8) and 0xFF
                val b = px and 0xFF
                inputBuf.putFloat(NsfwVisionGuard.normalizeRgbChannel(r))
                inputBuf.putFloat(NsfwVisionGuard.normalizeRgbChannel(g))
                inputBuf.putFloat(NsfwVisionGuard.normalizeRgbChannel(b))
            }
            inputBuf.rewind()

            val output = Array(1) { FloatArray(NUM_CLASSES) }
            synchronized(interpreter) {
                runMethod.invoke(interpreter, inputBuf, output)
            }
            val scores = output[0]
            NsfwVisionGuard.NsfwScores(
                drawings = scores[0],
                hentai = scores[1],
                neutral = scores[2],
                porn = scores[3],
                sexy = scores[4],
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
