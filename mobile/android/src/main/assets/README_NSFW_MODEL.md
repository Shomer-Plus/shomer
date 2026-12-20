# On-Device NSFW Vision Model (`assets/nsfw_mobilenet_v2.tflite`)

Shomer+ Android uses a **Dual-Path Active On-Device Vision Architecture** (ADR-0032 Phase 3, Issue #169) with zero cloud uploads and `$0` recurring inference cost:

## Path A — TensorFlow Lite MobileNetV2 (`org.tensorflow.lite.Interpreter`)
When `mobile/android/src/main/assets/nsfw_mobilenet_v2.tflite` is bundled:
- `build.gradle.kts` sets `androidResources { noCompress += "tflite" }` so Android memory-maps the model directly from the APK via `AssetFileDescriptor` without decompressing into RAM.
- `OptionalTfliteNsfwClassifier` initializes `org.tensorflow.lite.Interpreter` with **2 CPU threads** (`TFLITE_NUM_THREADS = 2`).
- Images are decoded with `BitmapFactory.Options.inSampleSize` downsampling targeting `224×224`, normalized to `[1, 224, 224, 3]` Float32 in `[0.0f, 1.0f]` (`pixel / 255.0f`, no 127.5 mean subtraction), and evaluated in `<30ms`.
- Expected 5-class output order (compatible with MIT-licensed **GantMan `nsfw_model`** MobileNetV2 1.4 quantized `.tflite`):
  1. `drawings`
  2. `hentai`
  3. `neutral`
  4. `porn`
  5. `sexy`

To bundle verified MIT-licensed weights locally or in release builds:
1. Obtain a verified MIT/Apache-2.0 MobileNetV2 `.tflite` model matching the `[1, 224, 224, 3]` Float32 `[0, 1]` input and 5-class output contract above.
2. Verify its SHA-256 checksum against the upstream release before committing or packaging.
3. Place the file at `mobile/android/src/main/assets/nsfw_mobilenet_v2.tflite`.

## Path B — Active Zero-Dependency Pixel/YCbCr Spatial Classifier (`PixelHeuristicNsfwClassifier`)
When `nsfw_mobilenet_v2.tflite` is not bundled (default repository state — no unverified third-party binary weights committed to Git):
- Shomer+ **never** falls back to a no-op classifier.
- `OptionalTfliteNsfwClassifier` automatically activates `PixelHeuristicNsfwClassifier`, a pure-Kotlin dual-space RGB (Kovac) + YCbCr (Chai & Ngan) skin-tone, central-region density, spatial contiguity, and luminance edge-entropy classifier running in `<15ms` per image (`<1ms` on LRU SHA-256 cache hits).
- Strictly conservative thresholds avoid false positives on text pages, icons (`<64px` or `<4KB`), landscapes, and portraits, while `BlocklistSyncManager.SAFETY_MUST_ALLOW` (`dirshu.co.il`, `gov.il`, etc.) always bypasses inspection cleanly.
