# ELVIS AI — Native Android App (Kotlin + Jetpack Compose)

Native Android Studio project converted from the ELVIS AI web application.

- **Application Name:** `ELVIS AI`
- **Application ID:** `com.elvisai.chat`
- **Minimum OS:** Android 14 (`minSdk = 34`, `targetSdk = 35`, `compileSdk = 35`)
- **Optimized For:** Samsung Galaxy A06 (`arm64-v8a`, 4GB RAM, 64GB storage)

## Features Preserved
- Dark modern ELVIS AI interface with the geometric E-prism icon and splash screen (plus Light mode toggle)
- Bottom navigation matching mobile ELVIS AI: **Home**, **Chat**, **Images**, **History**, **Settings** (+ **About**)
- AI text chat powered by your existing backend Gemini API integration (`/api/chat`)
- Multi-turn conversation memory stored locally in Room SQLite (`elvis_ai.db`)
- Optional Web Search toggle and English / Kiswahili / Auto response selector
- Native Android microphone voice input (`SpeechRecognizer`, `sw-TZ` & `en-US`) with clear permission/error messages
- Native Android voice responses (`TextToSpeech`, Auto Speak toggle, Listen/Stop per message, Test voice)
- AI image generation via your existing backend Pollinations Classic endpoint (`/api/images`) with:
  - 4/day Free plan countdown synced to Tanzania time (`Africa/Dar_es_Salaam`)
  - 45-second provider rate-limit countdown
  - Zero credit deduction on failed requests
  - Bounded local file storage (`filesDir/generated_images/`) + Save to Gallery (`Pictures/ELVIS AI`)

## Security Architecture
- **No secret API keys in the APK:** `GEMINI_API_KEY` and payment secrets stay strictly on your backend server.
- **HTTPS-only traffic:** `network_security_config.xml` sets `cleartextTrafficPermitted="false"`.
- **Encrypted session tokens:** Optional Firebase ID tokens are encrypted with AES-256-GCM via the hardware-backed Android Keystore.
- **Safe release signing:** `app/build.gradle.kts` reads signing credentials strictly from a gitignored `keystore.properties` file or environment variables — never hardcoded.

## Phone-Only Cloud Build (No Computer Needed — Samsung Galaxy A06)
1. Push this project to **GitHub** (in AI Studio, tap the **GitHub** button to sync this repository).
2. On your phone browser, open your GitHub repository → **Actions** tab → **Build ELVIS AI Android APK** → **Run workflow**.
3. Wait ~5–8 minutes for the cloud runner (Ubuntu + JDK 17 + Android SDK 35 + Gradle 8.9) to compile, sign, and verify the APK.
4. Open the **Releases** tab on your repository and tap **`ELVIS-AI-arm64-release.apk`** to download and install directly on your Samsung Galaxy A06.

*Optional permanent signing key:* To update future versions without uninstalling, save `ELVIS_KEYSTORE_BASE64`, `ELVIS_KEYSTORE_PASSWORD`, `ELVIS_KEY_ALIAS`, and `ELVIS_KEY_PASSWORD` in **GitHub Settings → Secrets and variables → Actions**. If omitted, the workflow safely generates a masked ephemeral release key for that build and deletes it immediately afterward.

## How to Build the Signed Release APK (With a Computer)

> **Note:** Google AI Studio does not include Java JDK, Gradle, or the Android SDK, so APK compilation cannot run inside AI Studio. Follow either the phone-only GitHub Actions steps above or these desktop Android Studio steps.

### 1. Open in Android Studio
1. Extract this ZIP archive to a folder on your computer.
2. Open **Android Studio** (Ladybug / 2024.2 or newer, bundled with JDK 17).
3. Click **Open** and select the extracted folder (the one containing `settings.gradle.kts`).
4. Android Studio will automatically download Gradle 8.9 (as configured in `gradle/wrapper/gradle-wrapper.properties`) and sync dependencies.
   - Make sure **Android SDK 35** (and **34**) is installed via **Settings → Languages & Frameworks → Android SDK**.

### 2. Verify Your Backend Server URL
By default, `app/build.gradle.kts` points to `https://elvis-ai-backend.onrender.com` (the free GitHub-connected Render web service defined in `render.yaml` at the repo root).

Once Render gives you your live `https://...` URL, you can:
- Paste it immediately in **ELVIS AI → Settings → Backend Server → Save URL** on your Samsung Galaxy A06 (no APK rebuild needed), **and/or**
- Save it as the GitHub repository variable **`ELVIS_API_BASE_URL`** (**Settings → Secrets and variables → Actions → Variables**) so future GitHub Actions APK builds bake it in automatically. **Never put `GEMINI_API_KEY` in `local.properties` or the APK.**

### 3. Create a Release Keystore (One Time)
In Android Studio's Terminal (or PowerShell / macOS Terminal):

```bash
keytool -genkey -v -keystore release-upload.jks -alias elvis-ai-release -keyalg RSA -keysize 2048 -validity 10000
```

Then copy `keystore.properties.example` to `keystore.properties` and fill in your real keystore path, alias, and passwords. Keep both files safe and out of Git.

### 4. Build the Signed Release APK
- **Using Android Studio UI:**
  **Build → Generate Signed App Bundle / APK → APK → Select `release-upload.jks` → Choose `release`**.
- **Using Command Line:**
  First run `gradle wrapper` once (if `gradlew` isn't generated yet), then:
  ```bash
  ./gradlew assembleRelease
  ```
  (On Windows: `gradlew.bat assembleRelease`)

The optimized `arm64-v8a` signed APK is created at:
```
app/build/outputs/apk/release/app-release.apk
```

### 5. Install on Samsung Galaxy A06
1. Copy `app-release.apk` to your Samsung Galaxy A06 (USB or cloud drive).
2. Tap the APK file in **My Files** and allow **Install unknown apps** when prompted.
3. Open **ELVIS AI**, allow Microphone permission when tapping the mic icon, and verify **Settings → Backend Server → Check**.

## Samsung Galaxy A06 Optimizations Included
- `minSdk = 34` (Android 14+, no legacy compatibility bloat)
- R8 code minification + resource shrinking enabled in `release`
- `arm64-v8a` ABI filter in `release` for a smaller APK footprint
- Coil image cache capped at 15% RAM / 48 MB disk
- Generated images stored as files instead of large Base64 blobs in SQLite
- Bounded bitmap decoding (`inSampleSize`) to prevent out-of-memory crashes on 4GB RAM
