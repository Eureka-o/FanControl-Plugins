param(
    [string]$OutPackagesDir = ""
)

$ErrorActionPreference = 'Stop'

$pluginDir = Split-Path -Parent $PSCommandPath
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $pluginDir '..\..'))
if ([string]::IsNullOrWhiteSpace($OutPackagesDir)) {
    $OutPackagesDir = Join-Path $repoRoot 'dist\packages'
}
$stageDir = Join-Path $repoRoot 'dist\stage\omen-fan'
$backendDir = Join-Path $pluginDir 'backend'

$mingwBin = 'D:\FanControlTools\CodeBlocks\MinGW\bin'
$gcc = Join-Path $mingwBin 'gcc.exe'
if (-not (Test-Path -LiteralPath $gcc)) {
    $gccCmd = Get-Command gcc -ErrorAction SilentlyContinue
    if (-not $gccCmd) {
        throw 'MinGW gcc not found for building omen-fan CGO sidecar'
    }
    $mingwBin = Split-Path -Parent $gccCmd.Source
    $gcc = $gccCmd.Source
}

$gopathValue = (& go env GOPATH 2>$null)
if (-not [string]::IsNullOrWhiteSpace($gopathValue)) {
    $gopathBin = Join-Path $gopathValue.Trim() 'bin'
    if ($env:PATH -notlike "*$gopathBin*") {
        $env:PATH = "$gopathBin;$env:PATH"
    }
}

$env:CGO_ENABLED = '1'
$env:CC = $gcc
if ($env:PATH -notlike "*$mingwBin*") {
    $env:PATH = "$mingwBin;$env:PATH"
}

if (Test-Path -LiteralPath $stageDir) {
    Remove-Item -LiteralPath $stageDir -Recurse -Force
}
New-Item -ItemType Directory -Path (Join-Path $stageDir 'backend') -Force | Out-Null

Push-Location $backendDir
try {
    & go test -count=1 ./... | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "omen-fan backend tests failed (exit $LASTEXITCODE)"
    }
    $winresJson = Join-Path $backendDir 'winres\winres.json'
    if (Test-Path -LiteralPath $winresJson) {
        & go-winres make --in winres/winres.json --out rsrc --arch amd64 | Out-Host
        if ($LASTEXITCODE -ne 0) {
            throw "go-winres failed for omen-fan (exit $LASTEXITCODE)"
        }
    }
    $exeOut = Join-Path $stageDir 'backend\omen-fan-driver.exe'
    & go build -buildvcs=false -trimpath -ldflags '-s -w' -o $exeOut . | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to build omen-fan-driver.exe (exit $LASTEXITCODE)"
    }
} finally {
    Remove-Item -LiteralPath (Join-Path $backendDir 'rsrc_windows_*.syso') -Force -ErrorAction SilentlyContinue
    Pop-Location
}

Copy-Item -LiteralPath (Join-Path $pluginDir 'plugin.json') -Destination (Join-Path $stageDir 'plugin.json')
Copy-Item -LiteralPath (Join-Path $pluginDir 'ui') -Destination (Join-Path $stageDir 'ui') -Recurse
if (Test-Path -LiteralPath (Join-Path $pluginDir 'THIRD_PARTY_NOTICES.md')) {
    Copy-Item -LiteralPath (Join-Path $pluginDir 'THIRD_PARTY_NOTICES.md') -Destination (Join-Path $stageDir 'THIRD_PARTY_NOTICES.md')
}

& (Join-Path $repoRoot 'scripts\pack-package.ps1') -SourceDir $stageDir -OutDir $OutPackagesDir
