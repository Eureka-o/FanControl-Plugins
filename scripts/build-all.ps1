param(
    [string]$ReleaseBaseUrl = "https://github.com/Eureka-o/FanControl-Plugins/releases/download",
    [string]$ThemesSourceDir = "",
    [string]$ThemeReleaseTag = "themes-v1.0.0"
)

$ErrorActionPreference = 'Stop'

$repoRoot = [System.IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $PSCommandPath) '..'))
$distRoot = Join-Path $repoRoot 'dist'
$packagesDir = Join-Path $distRoot 'packages'
New-Item -ItemType Directory -Path $packagesDir -Force | Out-Null

if ([string]::IsNullOrWhiteSpace($ThemesSourceDir)) {
    $siblingThemes = [System.IO.Path]::GetFullPath((Join-Path $repoRoot '..\FanControlPortable\themes'))
    if (Test-Path -LiteralPath $siblingThemes -PathType Container) {
        $ThemesSourceDir = $siblingThemes
    } else {
        $ThemesSourceDir = Join-Path $repoRoot 'themes'
    }
}

$rtssOutJson = & (Join-Path $repoRoot 'plugins\rtss-osd\build.ps1') -OutPackagesDir $packagesDir | Out-String
$rtssInfo = $rtssOutJson | ConvertFrom-Json

$omenOutJson = & (Join-Path $repoRoot 'plugins\omen-fan\build.ps1') -OutPackagesDir $packagesDir | Out-String
$omenInfo = $omenOutJson | ConvertFrom-Json

$prevCatalogMap = @{}
$prevCatalogPath = Join-Path $repoRoot 'catalog.json'
if (Test-Path -LiteralPath $prevCatalogPath -PathType Leaf) {
    try {
        $prevCatalog = Get-Content -LiteralPath $prevCatalogPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($p in @($prevCatalog.plugins)) {
            $prevCatalogMap["$($p.id)@$($p.version)"] = $p
        }
    } catch {}
}

$rtssKey = "rtss-osd@$($rtssInfo.Version)"
$rtssDirty = (& git -C $repoRoot status --short -- plugins/rtss-osd 2>$null | Out-String).Trim()
if ($prevCatalogMap.ContainsKey($rtssKey) -and [string]::IsNullOrWhiteSpace($rtssDirty)) {
    $rtssInfo.Sha256 = [string]$prevCatalogMap[$rtssKey].sha256
    $rtssInfo.Size   = [int64]$prevCatalogMap[$rtssKey].size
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
        $themePackages += [PSCustomObject]@{
            Id          = [string]$packInfo.Id
            Name        = [string]$(if ($meta.name) { $meta.name } else { $packInfo.Id })
            Version     = [string]$packInfo.Version
            Base        = $base
            Layer       = $layer
            Author      = [string]$(if ($meta.author) { $meta.author } else { 'Eureka-o' })
            Description = [string]$meta.description
            ZipName     = [System.IO.Path]::GetFileName($packInfo.ZipPath)
            Sha256      = [string]$packInfo.Sha256
            Size        = [int64]$packInfo.Size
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
            sha256         = $tp.Sha256
            size           = $tp.Size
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
                sha256          = [string]$rtssInfo.Sha256
                size            = [int64]$rtssInfo.Size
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
                sha256          = [string]$omenInfo.Sha256
                size            = [int64]$omenInfo.Size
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
