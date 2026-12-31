param(
    [string]$AvdName = "SalesRepair_Pixel",
    [switch]$Headless,
    [switch]$ColdBoot
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$sdkDir = Join-Path $repoRoot "tools\android-sdk"
$androidUserHome = Join-Path $repoRoot "tools\android-home"
$avdHome = Join-Path $androidUserHome "avd"
$jdkDir = "E:\Solfwares\Tools\jdk-17"

$emulatorExe = Join-Path $sdkDir "emulator\emulator.exe"
if (-not (Test-Path $emulatorExe)) {
    throw "Chua cai Android Emulator tai $emulatorExe."
}

New-Item -ItemType Directory -Force -Path $avdHome | Out-Null

$env:JAVA_HOME = $jdkDir
$env:ANDROID_HOME = $sdkDir
$env:ANDROID_SDK_ROOT = $sdkDir
$env:ANDROID_USER_HOME = $androidUserHome
$env:ANDROID_AVD_HOME = $avdHome
$env:PATH = "$jdkDir\bin;$sdkDir\emulator;$sdkDir\platform-tools;$sdkDir\cmdline-tools\latest\bin;$env:PATH"

$argsList = @("-avd", $AvdName, "-gpu", "auto", "-netdelay", "none", "-netspeed", "full")
if ($Headless) {
    $argsList += @("-no-window", "-no-audio", "-no-boot-anim")
}
if ($ColdBoot) {
    $argsList += "-no-snapshot-load"
}

Write-Host "Dang khoi dong may ao Android '$AvdName' (toan bo du lieu tren o E:\...tools\)..."
& $emulatorExe @argsList
