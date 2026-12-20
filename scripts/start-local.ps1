# Runs FaceForge (editor + API + .prg compiler) on this Windows PC.
#
#   powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1          # build + start
#   powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1 -NoBuild # start only
#
# Then open http://localhost:8080
#
# Requirements (one-time):
#   - mise with node@24 and java@temurin-21  (mise install node@24 java@temurin-21)
#   - Garmin Connect IQ SDK installed with the SDK Manager (picked up automatically)
#   - Signing key at %USERPROFILE%\.faceforge\developer_key.der (PKCS#8 DER),
#     or CONNECTIQ_KEY_PATH pointing to one.
param(
  [switch]$NoBuild,
  [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Get-Command mise -ErrorAction SilentlyContinue)) {
  throw "mise not found. Install it from https://mise.jdx.dev and run: mise install node@24 java@temurin-21"
}

$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = "0"
$env:JAVA_HOME = (mise where java@temurin-21).Trim()
$env:PORT = "$Port"

$key = if ($env:CONNECTIQ_KEY_PATH) { $env:CONNECTIQ_KEY_PATH } else { Join-Path $env:USERPROFILE ".faceforge\developer_key.der" }
if (-not (Test-Path $key)) {
  Write-Warning "Signing key not found at $key - export works, but 'Compile .prg' will fail."
}

if (-not $NoBuild) {
  Write-Host "Installing dependencies..." -ForegroundColor Cyan
  mise exec node@24 -- corepack pnpm@10 install
  if ($LASTEXITCODE -ne 0) { throw "pnpm install failed" }

  Write-Host "Building editor and API..." -ForegroundColor Cyan
  mise exec node@24 -- corepack pnpm@10 --filter "@workspace/faceforge" --filter "@workspace/api-server" run build
  if ($LASTEXITCODE -ne 0) { throw "build failed" }
}

Write-Host "FaceForge running at http://localhost:$Port  (Ctrl+C to stop)" -ForegroundColor Green
Start-Process "http://localhost:$Port"
Set-Location (Join-Path $root "artifacts\api-server")
mise exec node@24 java@temurin-21 -- node --enable-source-maps ./dist/index.mjs
