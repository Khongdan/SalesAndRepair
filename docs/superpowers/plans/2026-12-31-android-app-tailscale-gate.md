# Android Tailscale WebView Shell, iPhone PWA & GitHub APK Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the lightweight Kotlin Android WebView Shell APK (`vn.khongdan.salesrepair`) with instant Tailscale VPN detection, Workshop Studio Connection Gate UI (Tone A), full camera/upload/print/download bridges, lightweight iPhone PWA polish, and automated GitHub Releases APK publishing.

**Architecture:** Pure Kotlin + AndroidX XML/Material Components shell (`minSdk 26`, `targetSdk 35`) separated into testable JVM core logic (`ServerUrlPolicy`, `TailscaleIpDetector`, `ConnectionGateEvaluator`, `TrustedOriginGuard`, `DownloadPayloadParser`), Workshop Studio native UI resources (Obsidian Dark + Porcelain Light + Plus Jakarta Sans + JetBrains Mono), and a guarded WebView host (`MainActivity` + `AndroidHostBridge`). Frontend receives additive PWA metadata/icons plus a subtle Android APK download link in `More.jsx` hidden inside the Android app; GitHub Actions automates tests, APK build, and GitHub Releases publishing.

**Tech Stack:** Kotlin 1.9.25, Gradle 8.8, Android Gradle Plugin 8.5.2, AndroidX (Core, AppCompat, Material, SplashScreen, Lifecycle, Activity), JUnit 4, React/Vite (existing `frontend`), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-31-android-app-tailscale-gate-design.md`

## Global Constraints

- `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`, Application ID `vn.khongdan.salesrepair`, App Label `Sales & Repair`.
- Default Server URL: `https://shop-khongdan.duckdns.org`; health endpoint: `<serverUrl>/api/health` (HTTP 200 `{ "success": true, ... }` = OK, HTTP 503 = `SERVER_STARTING`).
- Android 11+ `<queries>` block for `com.tailscale.ipn`; permissions strictly limited to `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `VIBRATE`.
- Release build enforces `cleartextTrafficPermitted="false"` and rejects `http://` in URL settings; Debug build permits cleartext HTTP for local LAN testing.
- Tone A exact Vietnamese copy (`Cần bật Tailscale VPN`, `Không có kết nối mạng`, `Máy chủ đang khởi động`, `Chưa thấy máy chủ cửa hàng`, `Đang kết nối tới cửa hàng...`).
- Workshop Studio 3-layer tokens (`#080C12`/`#111824`/`#14B8A6`/`#F59E0B` dark; `#F1F5F9`/`#FFFFFF`/`#0D9488`/`#B45309` light), `>= 48dp` Android touch targets (`52dp` primary CTA), zero emojis as structural icons.
- Drive E storage rule: zero SDK/cache files written to `C:`; Android SDK inside `tools/android-sdk`, `ANDROID_USER_HOME` inside `tools/android-home`, JDK at `E:\Solfwares\Tools\jdk-17`, Gradle cache at `E:\Solfwares\Tools\gradle-home`.
- GitHub Releases direct APK asset name: `SalesAndRepair-android.apk` on `Khongdan/SalesAndRepair`.

## Review Focus

1. **Tailscale CGNAT boundary precision:** IPs at `100.63.255.255` and `100.128.0.0` must NOT be misclassified as Tailscale CGNAT (`100.64.0.0/10`), while `100.64.0.0` through `100.127.255.255` (including `100.100.206.10`) MUST match.
2. **Release URL validation bypasses:** URLs with uppercase scheme `HTTP://`, whitespace, credentials, missing host, or trailing paths/slashes must be sanitized/rejected safely; release builds must reject `http://`.
3. **Origin spoofing on JS bridge & deep links:** `https://shop-khongdan.duckdns.org.evil.com` or different ports/schemes must NEVER match configured origin `https://shop-khongdan.duckdns.org`.
4. **Download filename & payload safety:** Path traversal filenames (`../../evil.xlsx`), empty/missing filenames, or oversized base64 payloads (> 25 MB) must be sanitized or rejected cleanly.
5. **Mid-session disconnect & `onResume` race safety:** When VPN is toggled ON and user returns immediately, transient first failure must retry once before showing error; mid-session disconnect must NOT clear loaded WebView state.

---

### Task 1: Workspace Android SDK Setup, `.gitignore` & Gradle Scaffold

**Files:**
- Modify: `.gitignore`
- Create: `scripts/build-android.ps1`
- Create: `mobile/android/settings.gradle.kts`, `mobile/android/build.gradle.kts`, `mobile/android/gradle.properties`, `mobile/android/gradle/wrapper/gradle-wrapper.properties`, `mobile/android/gradlew`, `mobile/android/gradlew.bat`, `mobile/android/app/build.gradle.kts`, `mobile/android/app/proguard-rules.pro`
- Create: `mobile/android/app/src/main/AndroidManifest.xml`, `mobile/android/app/src/main/res/xml/network_security_config.xml`, `mobile/android/app/src/debug/res/xml/network_security_config.xml`, `mobile/android/app/src/main/res/xml/file_paths.xml`

- [ ] Install Android `cmdline-tools`, `platforms;android-35`, `build-tools;35.0.0` into `tools/android-sdk` (all env vars on E: / workspace, zero `C:` writes) and add `tools/android-sdk/`, `tools/android-home/`, `tools/signing/`, `mobile/android/.gradle/`, `mobile/android/app/build/`, `mobile/android/local.properties` to `.gitignore`.
- [ ] Generate Gradle 8.8 wrapper inside `mobile/android/` using cached `E:\Solfwares\Tools\gradle-home\wrapper\dists\gradle-8.8-bin`.
- [ ] Create `scripts/build-android.ps1` accepting `-Task` (`testDebugUnitTest`, `assembleDebug`, `assembleRelease`, etc.) with `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_USER_HOME`, `GRADLE_USER_HOME` set cleanly.
- [ ] Verify `./scripts/build-android.ps1 -Task tasks` exits 0.

---

### Task 2: Core Logic (TDD — Pure JVM Kotlin + JUnit 4)

**Files:**
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/core/ServerUrlPolicy.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/core/TailscaleIpDetector.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/core/TrustedOriginGuard.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/core/ConnectionGateEvaluator.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/core/DownloadPayloadParser.kt`
- Test: `mobile/android/app/src/test/java/vn/khongdan/salesrepair/core/CoreLogicTest.kt`

**Interfaces:**
- Produces:
  - `ServerUrlPolicy.normalizeAndValidate(raw: String, allowCleartext: Boolean): ValidationResult` (`Valid(normalizedOriginUrl)` | `Invalid(message)`)
  - `TailscaleIpDetector.isTailscaleCgnatIp(ip: String): Boolean`
  - `TrustedOriginGuard.isSameOrigin(candidateUrl: String?, trustedBaseUrl: String): Boolean`
  - `TrustedOriginGuard.extractAllowedDeepLink(intentUrl: String?, trustedBaseUrl: String): String?`
  - `ConnectionGateEvaluator.evaluate(snapshot: NetworkSnapshot, resolvedIps: List<String>, healthProbe: () -> HealthProbeResult): GateOutcome` (`Ready(targetUrl)` | `Gate(state, diagnostic)`)
  - `DownloadPayloadParser.parse(filename: String?, mimeType: String?, base64Data: String, maxBytes: Int = 25 * 1024 * 1024): ParsedDownload?`

- [ ] Write comprehensive failing JUnit tests covering all 5 Review Focus items + all 5 `GateState` values (`CHECKING`, `TAILSCALE_OFF`, `NO_INTERNET`, `SERVER_STARTING`, `SERVER_UNREACHABLE`), run `testDebugUnitTest`, watch RED fail.
- [ ] Implement minimal, clean Kotlin core classes; run `testDebugUnitTest`, watch GREEN pass.

---

### Task 3: Workshop Studio Native UI, Fonts, Icons & Assets

**Files:**
- Create: `mobile/android/app/src/main/res/values/colors.xml`, `res/values-night/colors.xml`, `res/values/themes.xml`, `res/values/strings.xml`
- Create: `mobile/android/app/src/main/res/font/` (`plus_jakarta_sans_*.ttf`, `jetbrains_mono_medium.ttf`, font family XMLs)
- Create: Vector drawables (`ic_brand_wrench.xml`, `ic_vpn_off.xml`, `ic_wifi_off.xml`, `ic_server_alert.xml`, `ic_server_boot.xml`, `ic_tailscale_open.xml`, `ic_refresh.xml`, adaptive launcher icon `mipmap-anydpi-v26/ic_launcher*.xml` + foreground/background drawables)
- Create: Custom `BannerBackdropView.kt` (renders 24dp technical grid + state-reactive radial glow matching `--banner-grid-line` and `--banner-glow-*`), `activity_main.xml`, `dialog_server_url.xml`, drawables for rounded cards/buttons (`52dp` primary gradient CTA, `48dp` secondary CTA, status pill, floating disconnect banner).

- [ ] Download/bundle open-source `Plus Jakarta Sans` and `JetBrains Mono` TTF subsets (or generate clean font resources) and build exact Workshop Obsidian & Crisp Porcelain resource files matching `frontend/src/styles/global.css`.
- [ ] Verify resource compilation with `compileDebugSources`.

---

### Task 4: WebView Shell, Native Bridges & MainActivity

**Files:**
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/data/ServerConfigStore.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/net/AndroidNetworkInspector.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/net/HttpHealthProber.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/web/WebBridgeScripts.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/web/AndroidHostBridge.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/ui/ServerUrlBottomSheet.kt`
- Create: `mobile/android/app/src/main/java/vn/khongdan/salesrepair/MainActivity.kt`

- [ ] Implement `MainActivity` connecting SplashScreen, Edge-to-Edge `WindowInsetsCompat`, Connection Gate UI (all 5 Tone A states + 1-tap launch `com.tailscale.ipn` + fallback Play Store/VPN Settings + `onResume` auto-reconnect with 1 retry + mid-session non-destructive Floating Banner), deep-link `pendingTargetUrl` handling, `WebView` with camera `onPermissionRequest`, `onShowFileChooser` + `FileProvider` camera capture, origin-gated `AndroidHostBridge` (`printPage`, `printHtml` offscreen WebView -> `PrintManager`, `saveDownloadedFile` -> `MediaStore.Downloads`, `onThemeChanged` -> system bar appearance), and double-back-to-exit on root.
- [ ] Run full `testDebugUnitTest` + `assembleDebug` and verify APK is generated cleanly.

---

### Task 5: iPhone PWA Polish, In-Web APK Link, GitHub Actions CI & README

**Files:**
- Create: `frontend/public/manifest.webmanifest`
- Create: `frontend/public/icons/` (`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` generated deterministically via Node/Python script from Workshop Studio brand spec)
- Modify: `frontend/index.html`
- Modify: `frontend/src/pages/More/More.jsx` (add Android APK download row under system settings, hidden when `window.AndroidHost` is present)
- Create: `.github/workflows/build-android-apk.yml` (automated JUnit tests + APK build + GitHub Release `android-latest` / `android-v*` with `SalesAndRepair-android.apk` and `SHA256SUMS.txt`)
- Modify: `README.md` (add dedicated GitHub APK download section + iPhone PWA guide + local Android build guide)

- [ ] Generate crisp Workshop Studio PNG icons into `frontend/public/icons/` and wire `manifest.webmanifest` + Apple meta tags in `frontend/index.html`.
- [ ] Add Android APK download row in `More.jsx` pointing to `https://github.com/Khongdan/SalesAndRepair/releases/latest`.
- [ ] Create `.github/workflows/build-android-apk.yml` and update `README.md`.
- [ ] Verify `npm test --prefix frontend`, `npm run build --prefix frontend`, and confirm `frontend/dist/manifest.webmanifest` + icons exist.

---

### Task 6: Whole-Branch Verification & Independent Code Review

- [ ] Run full verification suite: Android `testDebugUnitTest` + `assembleDebug` + `assembleRelease` (checking APK outputs), frontend `npm test` + `npm run build`, backend `npm test` (sanity check), and check `git status` + verify zero cache/SDK footprints on `C:`.
- [ ] Dispatch fresh code-reviewer subagent against full diff + spec + Review Focus.
- [ ] Fix any Critical/Important findings via RED→GREEN TDD and re-run full verification suite.
