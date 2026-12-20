# Shomer Android ProGuard / R8 Rules

# Keep WebView JavaScript bridge methods
-keepclassmembers class org.shomer.protection.MainActivity$ShomerBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Android manifest components
-keep class org.shomer.protection.MainActivity { *; }
-keep class org.shomer.android.ShomerVpnService { *; }
-keep class org.shomer.android.ShomerAdminReceiver { *; }
-keep class org.shomer.android.ChannelGuardService { *; }

# Keep TensorFlow Lite runtime JNI bindings (ADR-0032 Phase 3, Issue #169)
-keep class org.tensorflow.lite.** { *; }
