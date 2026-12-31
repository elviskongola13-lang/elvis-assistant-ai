import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
}

// Optional local.properties override for custom backend URL (never store secret API keys here!)
val localProps = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}

// Release signing credentials read strictly from gitignored keystore.properties or env vars.
val keystoreProps = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}

fun signingProp(key: String, envKey: String): String? {
    val fromFile = keystoreProps.getProperty(key)?.trim()
    if (!fromFile.isNullOrEmpty()) return fromFile
    val fromEnv = System.getenv(envKey)?.trim()
    return if (!fromEnv.isNullOrEmpty()) fromEnv else null
}

val defaultApiBaseUrl = (
    localProps.getProperty("elvis.api.baseUrl")
        ?: project.findProperty("ELVIS_API_BASE_URL") as? String
        ?: System.getenv("ELVIS_API_BASE_URL")
        ?: "https://elvis-ai-backend.onrender.com"
    ).trim().trimEnd('/').also { url ->
    val lower = url.lowercase()
    require(lower.startsWith("https://")) {
        "ELVIS_API_BASE_URL must start with https:// (got: $url)"
    }
    require(!lower.contains("://localhost") && !lower.contains("://127.0.0.1") && !lower.contains("://10.0.2.2")) {
        "ELVIS_API_BASE_URL must not point to localhost or 127.0.0.1 (got: $url)"
    }
}

fun escapeBuildConfigString(value: String): String =
    value.replace("\\", "\\\\").replace("\"", "\\\"")

android {
    namespace = "com.elvisai.chat"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.elvisai.chat"
        minSdk = 34 // Android 14+
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Public HTTPS endpoint of the ELVIS AI backend server.
        // Secret API keys (such as GEMINI_API_KEY) remain strictly on the server.
        buildConfigField(
            "String",
            "DEFAULT_API_BASE_URL",
            "\"${escapeBuildConfigString(defaultApiBaseUrl)}\""
        )

        vectorDrawables {
            useSupportLibrary = true
        }
    }

    val releaseStorePath = signingProp("storeFile", "ELVIS_KEYSTORE_FILE")
    val releaseStorePassword = signingProp("storePassword", "ELVIS_KEYSTORE_PASSWORD")
    val releaseKeyAlias = signingProp("keyAlias", "ELVIS_KEY_ALIAS")
    val releaseKeyPassword = signingProp("keyPassword", "ELVIS_KEY_PASSWORD")
    val hasReleaseSigning = !releaseStorePath.isNullOrEmpty() &&
        !releaseStorePassword.isNullOrEmpty() &&
        !releaseKeyAlias.isNullOrEmpty() &&
        !releaseKeyPassword.isNullOrEmpty()

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                val candidate = file(releaseStorePath!!)
                storeFile = if (candidate.isAbsolute) candidate else rootProject.file(releaseStorePath)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
                enableV1Signing = false // Android 14+ uses v2/v3 APK signing
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isMinifyEnabled = false
        }
        release {
            // Optimized for Samsung Galaxy A06 (4GB RAM / 64GB storage)
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Keep release APK lean for ARM64 phones like Samsung Galaxy A06
            ndk {
                abiFilters += listOf("arm64-v8a")
            }
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += setOf(
                "/META-INF/{AL2.0,LGPL2.1}",
                "META-INF/LICENSE*",
                "META-INF/NOTICE*"
            )
        }
    }
}

ksp {
    arg("room.schemaLocation", "$projectDir/schemas")
    arg("room.incremental", "true")
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.navigation.compose)

    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)

    implementation(libs.androidx.datastore.preferences)

    implementation(libs.okhttp)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.coil.compose)

    testImplementation(libs.junit)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
