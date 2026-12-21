plugins {
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.1.0"
}

android {
    namespace = "org.shomer.protection"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.shomer.protection"
        minSdk = 26
        targetSdk = 35
        versionCode = 50
        versionName = "0.0.0.7"
    }

    flavorDimensions += "distribution"
    productFlavors {
        create("standard") {
            dimension = "distribution"
            buildConfigField("boolean", "HAS_CHANNEL_GUARD", "false")
        }
        create("enterprise") {
            dimension = "distribution"
            buildConfigField("boolean", "HAS_CHANNEL_GUARD", "true")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    androidResources {
        noCompress += "tflite"
    }

    packaging {
        resources {
            excludes += setOf("META-INF/versions/9/OSGI-INF/MANIFEST.MF")
        }
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("SHOMER_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("SHOMER_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("SHOMER_KEY_ALIAS") ?: "shomer-release"
                keyPassword = System.getenv("SHOMER_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isDebuggable = false
            isMinifyEnabled = false
            ndk {
                // Keep real phone ABIs only in release APKs (drops x86/x86_64 emulator TFLite libs, cutting APK size ~50%)
                abiFilters += listOf("arm64-v8a", "armeabi-v7a")
            }
            val ksPath = System.getenv("SHOMER_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("org.bouncycastle:bcpkix-jdk18on:1.79")
    implementation("org.tensorflow:tensorflow-lite:2.16.1")
    testImplementation("junit:junit:4.13.2")
}
