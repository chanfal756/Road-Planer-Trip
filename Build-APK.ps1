# RoadWizard Pro - Permanent Build Configuration Script
# This script ensures your project settings are correct and builds your APK.

param(
    [string]$ProjectPath = ".",
    [switch]$Clean = $false,
    [bool]$CopyToDesktop = $true
)

# --- Configuration Constants ---
$CORRECT_SDK_PATH = "C:\Users\Anfal\AppData\Local\Android\Sdk"

function Write-Step {
    param([string]$msg)
    Write-Host ""
    Write-Host ">>> $msg" -ForegroundColor Cyan
}

function Fail {
    param([string]$msg)
    Write-Host ""
    Write-Host "[! ERROR]: $msg" -ForegroundColor Red
    exit 1
}

Write-Host "=======================================" -ForegroundColor Yellow
Write-Host "   ROADWIZARD PRO - CONFIG & BUILD" -ForegroundColor Yellow
Write-Host "=======================================" -ForegroundColor Yellow

# 1. Project Path Check
$FullProjectPath = (Resolve-Path $ProjectPath).Path
if (-not (Test-Path $FullProjectPath)) {
    Fail "Project folder not found at $ProjectPath"
}

# 2. SEFL-HEAL / VERIFY SETTINGS
Write-Step "Verifying Project Settings..."

# Check local.properties
$LocalProps = Join-Path $FullProjectPath "android\local.properties"
Write-Host "  - Checking Android SDK path..."
$SdkLine = "sdk.dir=" + $CORRECT_SDK_PATH.Replace('\', '/')
Set-Content -Path $LocalProps -Value $SdkLine -Encoding Ascii

# Patching Java 21 to Java 17 (User has Java 17)
# Files to check: 
# - node_modules/@capacitor/android/capacitor/build.gradle
# - android/app/capacitor.build.gradle
# - android/app/build.gradle
Write-Host "  - Ensuring Java 17 compatibility..."
$FilesToPatch = @(
    Join-Path $FullProjectPath "node_modules\@capacitor\android\capacitor\build.gradle",
    Join-Path $FullProjectPath "android\app\capacitor.build.gradle",
    Join-Path $FullProjectPath "android\app\build.gradle"
)

foreach ($file in $FilesToPatch) {
    if (Test-Path $file) {
        $content = Get-Content $file -Raw
        if ($content -match "VERSION_21") {
            Write-Host "    [!] Patching $file to use Java 17..." -ForegroundColor Yellow
            $content = $content -replace "VERSION_21", "VERSION_17"
            Set-Content -Path $file -Value $content -Encoding Ascii
        }
    }
}

# 3. BUILD PROCESS
Write-Step "Building Web Assets..."
Push-Location $FullProjectPath
npm run build
if ($LASTEXITCODE -ne 0) { 
    Pop-Location
    Fail "Web build failed." 
}

# Note: We skip 'npx cap sync android' here because it regenerates 'capacitor.build.gradle' 
# with VERSION_21. We already synced once, and assets are copied.
# If we must sync, we should patch AFTER sync.

Write-Step "Syncing Capacitor..."
npx cap sync android
if ($LASTEXITCODE -ne 0) { 
    Pop-Location
    Fail "Capacitor sync failed." 
}

# Patch AGAIN after sync because sync overwrites capacitor.build.gradle
$CapGenFile = Join-Path $FullProjectPath "android\app\capacitor.build.gradle"
if (Test-Path $CapGenFile) {
    $content = Get-Content $CapGenFile -Raw
    if ($content -match "VERSION_21") {
        Write-Host "    [!] Re-patching generated file to use Java 17..." -ForegroundColor Yellow
        $content = $content -replace "VERSION_21", "VERSION_17"
        Set-Content -Path $CapGenFile -Value $content -Encoding Ascii
    }
}

Write-Step "Running Android Gradle Build..."
$AndroidDir = Join-Path $FullProjectPath "android"
Set-Location $AndroidDir
if ($Clean) { 
    .\gradlew.bat clean 
}
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { 
    Pop-Location
    Fail "Gradle build failed." 
}

# 4. EXPORT
$ApkSrc = Join-Path $AndroidDir "app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $ApkSrc) {
    Write-Host ""
    Write-Host "BUILD SUCCESSFUL!" -ForegroundColor Green
    if ($CopyToDesktop) {
        $DesktopFolder = [Environment]::GetFolderPath("Desktop")
        $DesktopPath = Join-Path $DesktopFolder "old road map.apk"
        Copy-Item $ApkSrc $DesktopPath -Force
        Write-Host "APK copied to Desktop: $DesktopPath" -ForegroundColor Green
    }

} else {
    Pop-Location
    Fail "Build finished but APK file not found at $ApkSrc"
}

Pop-Location
