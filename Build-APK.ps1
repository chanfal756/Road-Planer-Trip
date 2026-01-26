# RoadWizard Pro - Permanent Build Configuration Script
# This script ensures your project settings are correct and builds your APK.

param(
    [string]$ProjectPath = "C:\Users\Anfal\Desktop\road map\road-trip-planner",
    [switch]$Clean = $false,
    [bool]$CopyToDesktop = $true
)

# --- Configuration Constants ---
$CORRECT_SDK_PATH = "C:\Users\Anfal\AppData\Local\Android\Sdk"

function Write-Step ([string]$msg) {
    Write-Host "`n>>> $msg" -ForegroundColor Cyan
}

function Fail ([string]$msg) {
    Write-Host "`n[! ERROR]: $msg" -ForegroundColor Red
    exit 1
}

Write-Host "=======================================" -ForegroundColor Yellow
Write-Host "   ROADWIZARD PRO - CONFIG & BUILD" -ForegroundColor Yellow
Write-Host "=======================================" -ForegroundColor Yellow

# 1. Project Path Check
if (-not (Test-Path $ProjectPath)) {
    Fail "Project folder not found at $ProjectPath"
}

# 2. SEFL-HEAL / VERIFY SETTINGS
Write-Step "Verifying Project Settings..."

# Check local.properties
$LocalProps = Join-Path $ProjectPath "android\local.properties"
Write-Host "  - Checking Android SDK path..."
[IO.File]::WriteAllText($LocalProps, "sdk.dir=$($CORRECT_SDK_PATH)", [System.Text.Encoding]::ASCII)

# Patching Capacitor Library (Fixes Java 17/21 mismatch if node_modules were reinstalled)
$CapLibBuild = Join-Path $ProjectPath "node_modules\@capacitor\android\capacitor\build.gradle"
if (Test-Path $CapLibBuild) {
    Write-Host "  - Checking Java 17 compatibility in Capacitor library..."
    $content = Get-Content $CapLibBuild -Raw
    if ($content -match "VERSION_21") {
        Write-Host "    [!] Patching Capacitor Library to use Java 17..." -ForegroundColor Yellow
        $content = $content -replace "VERSION_21", "VERSION_17"
        [IO.File]::WriteAllText($CapLibBuild, $content, [System.Text.Encoding]::ASCII)
    }
}

# 3. BUILD PROCESS
Write-Step "Building Web Assets..."
Set-Location $ProjectPath
npm run build
if ($LASTEXITCODE -ne 0) { Fail "Web build failed." }

Write-Step "Syncing Capacitor..."
npx cap sync android
if ($LASTEXITCODE -ne 0) { Fail "Capacitor sync failed." }

Write-Step "Running Android Gradle Build..."
Set-Location (Join-Path $ProjectPath "android")
if ($Clean) { .\gradlew.bat clean }
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { Fail "Gradle build failed." }

# 4. EXPORT
$ApkSrc = Join-Path $ProjectPath "android\app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $ApkSrc) {
    Write-Host "`n✓ BUILD SUCCESSFUL!" -ForegroundColor Green
    if ($CopyToDesktop) {
        $DesktopPath = [System.IO.Path]::Combine([Environment]::GetFolderPath("Desktop"), "RoadWizardPro.apk")
        Copy-Item $ApkSrc $DesktopPath -Force
        Write-Host "✓ APK copied to Desktop: $DesktopPath" -ForegroundColor Green
    }
} else {
    Fail "Build finished but APK file not found."
}
