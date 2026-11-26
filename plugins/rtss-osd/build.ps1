param(
    [string]$OutPackagesDir = ""
)

$ErrorActionPreference = 'Stop'

$pluginDir = Split-Path -Parent $PSCommandPath
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $pluginDir '..\..'))
if ([string]::IsNullOrWhiteSpace($OutPackagesDir)) {
    $OutPackagesDir = Join-Path $repoRoot 'dist\packages'
}
$stageDir = Join-Path $repoRoot 'dist\stage\rtss-osd'

$gccCandidates = @(
    'D:\FanControlTools\CodeBlocks\MinGW\bin\gcc.exe',
    (Get-Command gcc -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue)
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }
$gcc = $gccCandidates | Select-Object -First 1
if (-not $gcc) {
    throw 'MinGW gcc not found for building rtss-osd.dll'
}

if (Test-Path -LiteralPath $stageDir) {
    Remove-Item -LiteralPath $stageDir -Recurse -Force
}
New-Item -ItemType Directory -Path (Join-Path $stageDir 'bin') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageDir 'ui') -Force | Out-Null

$dllOut = Join-Path $stageDir 'bin\rtss-osd.dll'
$sdkInclude = Join-Path $repoRoot 'sdk\inproc-c'
$srcFiles = @(
    (Join-Path $pluginDir 'src\rtss_osd.c'),
    (Join-Path $pluginDir 'src\rtss_shm.c'),
    (Join-Path $pluginDir 'src\rtss_layout.c')
)

& $gcc -shared -O2 -Wall -Wextra -std=c11 "-I$sdkInclude" -o $dllOut @srcFiles -ladvapi32 -static-libgcc
if ($LASTEXITCODE -ne 0) {
    throw "Failed to compile rtss-osd.dll (exit $LASTEXITCODE)"
}

Copy-Item -LiteralPath (Join-Path $pluginDir 'plugin.json') -Destination (Join-Path $stageDir 'plugin.json')
Copy-Item -LiteralPath (Join-Path $pluginDir 'ui\index.js') -Destination (Join-Path $stageDir 'ui\index.js')

& (Join-Path $repoRoot 'scripts\pack-package.ps1') -SourceDir $stageDir -OutDir $OutPackagesDir
