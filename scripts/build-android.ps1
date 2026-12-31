param(
    [string]$Task = "assembleDebug",
    [switch]$AllowDebugSigningForRelease
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $repoRoot "mobile\android"
$sdkDir = Join-Path $repoRoot "tools\android-sdk"
$androidUserHome = Join-Path $repoRoot "tools\android-home"
$jdkDir = "E:\Solfwares\Tools\jdk-17"
$gradleUserHome = "E:\Solfwares\Tools\gradle-home"

if (-not (Test-Path $jdkDir)) {
    throw "Khong tim thay JDK 17 tai $jdkDir"
}
if (-not (Test-Path $sdkDir)) {
    throw "Khong tim thay Android SDK tai $sdkDir. Hay cai commandlinetools + platforms;android-35 + build-tools;35.0.0 vao tools\android-sdk."
}

New-Item -ItemType Directory -Force -Path $androidUserHome | Out-Null
New-Item -ItemType Directory -Force -Path $gradleUserHome | Out-Null

$env:JAVA_HOME = $jdkDir
$env:ANDROID_HOME = $sdkDir
$env:ANDROID_SDK_ROOT = $sdkDir
$env:ANDROID_USER_HOME = $androidUserHome
$env:GRADLE_USER_HOME = $gradleUserHome
$env:PATH = "$jdkDir\bin;$sdkDir\cmdline-tools\latest\bin;$sdkDir\platform-tools;$env:PATH"

if ($AllowDebugSigningForRelease) {
    $env:ALLOW_DEBUG_SIGNING_FOR_RELEASE = "true"
}

$gradlew = Join-Path $androidDir "gradlew.bat"
if (-not (Test-Path $gradlew)) {
    throw "Khong tim thay $gradlew"
}

Push-Location $androidDir
try {
    & $gradlew $Task --no-daemon
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
} finally {
    Pop-Location
}

$distDir = Join-Path $androidDir "dist"
if ($Task -eq "assembleDebug") {
    $apk = Join-Path $androidDir "app\build\outputs\apk\debug\app-debug.apk"
    if (Test-Path $apk) {
        New-Item -ItemType Directory -Force -Path $distDir | Out-Null
        Copy-Item -Force $apk (Join-Path $distDir "SalesAndRepair-android-debug.apk")
        Write-Host "APK san sang: $(Join-Path $distDir 'SalesAndRepair-android-debug.apk')"
    }
} elseif ($Task -eq "assembleRelease") {
    $apk = Join-Path $androidDir "app\build\outputs\apk\release\app-release.apk"
    $unsigned = Join-Path $androidDir "app\build\outputs\apk\release\app-release-unsigned.apk"
    New-Item -ItemType Directory -Force -Path $distDir | Out-Null
    if (Test-Path $apk) {
        Copy-Item -Force $apk (Join-Path $distDir "SalesAndRepair-android.apk")
        Write-Host "APK san sang: $(Join-Path $distDir 'SalesAndRepair-android.apk')"
    } elseif (Test-Path $unsigned) {
        Copy-Item -Force $unsigned (Join-Path $distDir "SalesAndRepair-android-unsigned.apk")
        Write-Host "APK chua ky: $(Join-Path $distDir 'SalesAndRepair-android-unsigned.apk')"
    }
}
