<#
build-apk.ps1
PowerShell script to automate Capacitor Android APK build and optional signing.

Usage examples:
  # Build unsigned APK
  .\build-apk.ps1

  # Build and sign (interactive password prompt)
  .\build-apk.ps1 -KeystorePath C:\keys\my-release-key.jks -KeystoreAlias my-key-alias -BuildToolsVersion 34.0.0

Environment requirements:
- Node/npm and project dependencies installed (run `npm ci`).
- Android SDK with requested build-tools installed; set `ANDROID_HOME` or `ANDROID_SDK_ROOT` env var.
#>

param(
    [string]$KeystorePath = "",
    [string]$KeystoreAlias = "",
    [string]$BuildToolsVersion = "",
    [string]$AndroidSdkRoot = ""
)

function Fail($msg){ Write-Host "ERROR: $msg" -ForegroundColor Red; exit 1 }

Write-Host "Starting APK build process..."

if (-not (Test-Path "./dist/index.html")){
    Write-Host "dist/ not found. Building web assets first..."
    $env:VITE_GOOGLE_MAPS_API_KEY = $env:VITE_GOOGLE_MAPS_API_KEY
    npm run build || Fail "npm run build failed. Check logs."
}

Write-Host "Syncing web assets into Android project (npx cap sync android)..."
npx cap sync android || Fail "npx cap sync android failed"

Push-Location .\android
try{
    Write-Host "Running Gradle assembleRelease (this produces an unsigned APK)..."
    if (Test-Path .\gradlew.bat){
        .\gradlew.bat assembleRelease || Fail "Gradle assembleRelease failed"
    } else {
        Fail "gradlew.bat not found in android/; ensure Android project exists"
    }
} finally { Pop-Location }

$unsigned = Join-Path -Path (Resolve-Path "road-trip-planner\android\app\build\outputs\apk\release" -ErrorAction SilentlyContinue) -ChildPath "app-release-unsigned.apk"
if (-not (Test-Path $unsigned)){
    # try common path
    $unsigned = "android\app\build\outputs\apk\release\app-release-unsigned.apk"
}

Write-Host "Unsigned APK expected at: $unsigned"

if ($KeystorePath -and $KeystoreAlias){
    if (-not (Test-Path $KeystorePath)) { Fail "Keystore not found at $KeystorePath" }

    if (-not $BuildToolsVersion){ Fail "Please provide -BuildToolsVersion (example: 34.0.0)" }
    if (-not $AndroidSdkRoot){ $AndroidSdkRoot = $env:ANDROID_HOME; if(-not $AndroidSdkRoot){ $AndroidSdkRoot = $env:ANDROID_SDK_ROOT }}
    if (-not $AndroidSdkRoot){ Fail "Android SDK root not set. Set ANDROID_HOME or pass -AndroidSdkRoot" }

    $zipalign = Join-Path $AndroidSdkRoot "build-tools\$BuildToolsVersion\zipalign.exe"
    $apksigner = Join-Path $AndroidSdkRoot "build-tools\$BuildToolsVersion\apksigner.bat"
    if (-not (Test-Path $zipalign)) { Fail "zipalign not found at $zipalign" }
    if (-not (Test-Path $apksigner)) { Fail "apksigner not found at $apksigner" }

    $aligned = Join-Path (Split-Path $unsigned) "app-release-unsigned-aligned.apk"
    $signed = Join-Path (Split-Path $unsigned) "app-release-signed.apk"

    Write-Host "Aligning APK..."
    & $zipalign -v -p 4 $unsigned $aligned || Fail "zipalign failed"

    $password = Read-Host -AsSecureString "Enter keystore password (input hidden)"
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
    $plainPwd = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)

    Write-Host "Signing APK..."
    & $apksigner sign --ks $KeystorePath --ks-key-alias $KeystoreAlias --ks-pass pass:$plainPwd --out $signed $aligned || Fail "apksigner sign failed"

    Write-Host "Verifying signed APK..."
    & $apksigner verify $signed || Fail "apksigner verify failed"

    Write-Host "Signed APK ready: $signed" -ForegroundColor Green
    Write-Host "You can install it with: adb install -r `"$signed`""
} else {
    Write-Host "No keystore provided. Unsigned APK available at: $unsigned" -ForegroundColor Yellow
    Write-Host "To sign, run this script with -KeystorePath and -KeystoreAlias and -BuildToolsVersion (and optionally -AndroidSdkRoot)."
}

Write-Host "Done."
