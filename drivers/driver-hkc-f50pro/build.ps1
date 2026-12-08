param(
    [string]$OutPackagesDir = ""
)

$ErrorActionPreference = 'Stop'

$driverDir = Split-Path -Parent $PSCommandPath
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $driverDir '..\..'))
if ([string]::IsNullOrWhiteSpace($OutPackagesDir)) {
    $OutPackagesDir = Join-Path $repoRoot 'dist\packages'
}
$stageDir = Join-Path $repoRoot 'dist\stage\driver-hkc-f50pro'

if (Test-Path -LiteralPath $stageDir) {
    Remove-Item -LiteralPath $stageDir -Recurse -Force
}
New-Item -ItemType Directory -Path $stageDir -Force | Out-Null

Copy-Item -LiteralPath (Join-Path $driverDir 'plugin.json') -Destination (Join-Path $stageDir 'plugin.json')
Copy-Item -LiteralPath (Join-Path $driverDir 'driver.lua') -Destination (Join-Path $stageDir 'driver.lua')
if (Test-Path -LiteralPath (Join-Path $driverDir 'README.md')) {
    Copy-Item -LiteralPath (Join-Path $driverDir 'README.md') -Destination (Join-Path $stageDir 'README.md')
}

& (Join-Path $repoRoot 'scripts\pack-package.ps1') -SourceDir $stageDir -OutDir $OutPackagesDir
