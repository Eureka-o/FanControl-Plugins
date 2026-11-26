param(
    [string]$ReleaseBaseUrl = "https://github.com/Eureka-o/FanControl-Plugins/releases/download",
    [string]$ThemesSourceDir = "",
    [string]$ThemeReleaseTag = "themes-v1.1.0",
    [switch]$RefreshReleaseHashes,
    [switch]$RefreshThemeHashes
)

$ErrorActionPreference = 'Stop'

$repoRoot = [System.IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $PSCommandPath) '..'))
$distRoot = Join-Path $repoRoot 'dist'
$packagesDir = Join-Path $distRoot 'packages'
New-Item -ItemType Directory -Path $packagesDir -Force | Out-Null

if ([string]::IsNullOrWhiteSpace($ThemesSourceDir)) {
    $localThemes = Join-Path $repoRoot 'themes'
    $hasLocalThemes = (Test-Path -LiteralPath $localThemes -PathType Container) -and (@(Get-ChildItem -LiteralPath $localThemes -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'theme.json') -PathType Leaf }).Count -gt 0)
    if ($hasLocalThemes) {
        $ThemesSourceDir = $localThemes
    } else {
        $siblingThemes = [System.IO.Path]::GetFullPath((Join-Path $repoRoot '..\FanControlPortable\themes'))
        if (Test-Path -LiteralPath $siblingThemes -PathType Container) {
            $ThemesSourceDir = $siblingThemes
        } else {
            $ThemesSourceDir = $localThemes
        }
    }
}

$rtssOutJson = & (Join-Path $repoRoot 'plugins\rtss-osd\build.ps1') -OutPackagesDir $packagesDir | Out-String
$rtssInfo = $rtssOutJson | ConvertFrom-Json

$omenOutJson = & (Join-Path $repoRoot 'plugins\omen-fan\build.ps1') -OutPackagesDir $packagesDir | Out-String
$omenInfo = $omenOutJson | ConvertFrom-Json

$prevPluginsMap = @{}
$prevThemesMap = @{}
$prevCatalogPath = Join-Path $repoRoot 'catalog.json'
if (-not $RefreshReleaseHashes -and (Test-Path -LiteralPath $prevCatalogPath -PathType Leaf)) {
    try {
        $prevCatalog = Get-Content -LiteralPath $prevCatalogPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($p in @($prevCatalog.plugins)) {
            $prevPluginsMap["$($p.id)@$($p.version)"] = $p
        }
        foreach ($t in @($prevCatalog.themes)) {
            $prevThemesMap["$($t.id)@$($t.version)"] = $t
        }
    } catch {}
}

$themePackages = @()
if (Test-Path -LiteralPath $ThemesSourceDir -PathType Container) {
    $packScript = Join-Path $repoRoot 'scripts\pack-package.ps1'
    $themeDirs = Get-ChildItem -LiteralPath $ThemesSourceDir -Directory | Sort-Object Name
    foreach ($dir in $themeDirs) {
        $manifestPath = Join-Path $dir.FullName 'theme.json'
        $cssPath = Join-Path $dir.FullName 'theme.css'
        if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf) -or -not (Test-Path -LiteralPath $cssPath -PathType Leaf)) {
            continue
        }
        $meta = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $packJson = & $packScript -SourceDir $dir.FullName -OutDir $packagesDir | Out-String
        $packInfo = $packJson | ConvertFrom-Json
        $base = if ($meta.base -eq 'dark') { 'dark' } else { 'light' }
        $layer = if ($meta.layer -eq 'advanced') { 'advanced' } else { 'basic' }
        $tKey = "$($packInfo.Id)@$($packInfo.Version)"
        $remoteSha = [string]$packInfo.Sha256
        $remoteSize = [int64]$packInfo.Size
        if (-not $RefreshThemeHashes -and -not $RefreshReleaseHashes -and $prevThemesMap.ContainsKey($tKey)) {
            $remoteSha = [string]$prevThemesMap[$tKey].sha256
            $remoteSize = [int64]$prevThemesMap[$tKey].size
        }
        $themePackages += [PSCustomObject]@{
            Id           = [string]$packInfo.Id
            Name         = [string]$(if ($meta.name) { $meta.name } else { $packInfo.Id })
            Version      = [string]$packInfo.Version
            Base         = $base
            Layer        = $layer
            Author       = [string]$(if ($meta.author) { $meta.author } else { 'Eureka-o' })
            Description  = [string]$meta.description
            ZipName      = [System.IO.Path]::GetFileName($packInfo.ZipPath)
            LocalSha256  = [string]$packInfo.Sha256
            LocalSize    = [int64]$packInfo.Size
            RemoteSha256 = $remoteSha
            RemoteSize   = $remoteSize
        }
    }
}

$updatedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')

function New-CatalogObject {
    param([bool]$Local)

    $rtssZipName = [System.IO.Path]::GetFileName($rtssInfo.ZipPath)
    $omenZipName = [System.IO.Path]::GetFileName($omenInfo.ZipPath)

    $rtssUrl = if ($Local) { "packages/$rtssZipName" } else { "$ReleaseBaseUrl/rtss-osd-v$($rtssInfo.Version)/$rtssZipName" }
    $omenUrl = if ($Local) { "packages/$omenZipName" } else { "$ReleaseBaseUrl/omen-fan-v$($omenInfo.Version)/$omenZipName" }

    $rtssSha = [string]$rtssInfo.Sha256
    $rtssSz = [int64]$rtssInfo.Size
    $omenSha = [string]$omenInfo.Sha256
    $omenSz = [int64]$omenInfo.Size
    if (-not $Local) {
        $rtssKey = "rtss-osd@$($rtssInfo.Version)"
        if ($prevPluginsMap.ContainsKey($rtssKey)) {
            $rtssSha = [string]$prevPluginsMap[$rtssKey].sha256
            $rtssSz = [int64]$prevPluginsMap[$rtssKey].size
        }
        $omenKey = "omen-fan@$($omenInfo.Version)"
        if ($prevPluginsMap.ContainsKey($omenKey)) {
            $omenSha = [string]$prevPluginsMap[$omenKey].sha256
            $omenSz = [int64]$prevPluginsMap[$omenKey].size
        }
    }

    $themeEntries = @()
    foreach ($tp in $themePackages) {
        $themeUrl = if ($Local) { "packages/$($tp.ZipName)" } else { "$ReleaseBaseUrl/$ThemeReleaseTag/$($tp.ZipName)" }
        $themeEntries += [ordered]@{
            id             = $tp.Id
            name           = $tp.Name
            version        = $tp.Version
            base           = $tp.Base
            layer          = $tp.Layer
            author         = $tp.Author
            description    = $tp.Description
            minCoreVersion = '3.0.0'
            downloadUrl    = $themeUrl
            sha256         = $(if ($Local) { $tp.LocalSha256 } else { $tp.RemoteSha256 })
            size           = $(if ($Local) { $tp.LocalSize } else { $tp.RemoteSize })
        }
    }

    return [ordered]@{
        schemaVersion = 1
        updatedAt     = $updatedAt
        plugins       = @(
            [ordered]@{
                id              = 'rtss-osd'
                name            = 'RTSS OSD'
                description     = '在 RivaTuner Statistics Server OSD 中显示散热器风扇转速与位置锚点控制'
                version         = [string]$rtssInfo.Version
                category        = 'telemetry'
                runtime         = 'inproc-dll'
                uiSlot          = 'settings-panel'
                platform        = 'windows-amd64'
                minCoreVersion  = '3.0.0'
                protocolVersion = 1
                hostApiVersion  = 1
                author          = 'Eureka-o'
                homepage        = 'https://github.com/Eureka-o/FanControl-Plugins'
                downloadUrl     = $rtssUrl
                sha256          = $rtssSha
                size            = $rtssSz
                capabilities    = @('osd', 'fan-telemetry')
                tags            = @('osd', 'rtss', 'telemetry')
                restartRequired = $true
            },
            [ordered]@{
                id              = 'omen-fan'
                name            = 'HP OMEN'
                description     = 'HP OMEN 笔记本双风扇曲线、性能模式、GPU/CPU 功耗、电池养护、屏幕加速与 OMEN Gaming Hub 兼容控制插件'
                version         = [string]$omenInfo.Version
                category        = 'hardware'
                runtime         = 'sidecar'
                uiSlot          = 'sidebar-page'
                platform        = 'windows-amd64'
                minCoreVersion  = '3.0.0'
                protocolVersion = 1
                hostApiVersion  = 1
                author          = 'Eureka-o'
                homepage        = 'https://github.com/Eureka-o/FanControl-Plugins'
                downloadUrl     = $omenUrl
                sha256          = $omenSha
                size            = $omenSz
                capabilities    = @('status', 'fan-control', 'system-telemetry', 'power-control')
                tags            = @('omen', 'hp', 'fan-curve')
                restartRequired = $false
            }
        )
        themes        = $themeEntries
    }
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$remoteCatalogPath = Join-Path $repoRoot 'catalog.json'
$localCatalogPath = Join-Path $distRoot 'catalog.local.json'

[System.IO.File]::WriteAllText($remoteCatalogPath, ((New-CatalogObject -Local $false) | ConvertTo-Json -Depth 6) + "`n", $utf8NoBom)
[System.IO.File]::WriteAllText($localCatalogPath, ((New-CatalogObject -Local $true) | ConvertTo-Json -Depth 6) + "`n", $utf8NoBom)

Write-Host "Built marketplace packages & catalogs ($($themePackages.Count) themes):"
Write-Host "  Remote catalog: $remoteCatalogPath"
Write-Host "  Local catalog : $localCatalogPath"
