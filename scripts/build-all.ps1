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
    $ThemesSourceDir = Join-Path $repoRoot 'themes'
}

$rtssOutJson = & (Join-Path $repoRoot 'plugins\rtss-osd\build.ps1') -OutPackagesDir $packagesDir | Out-String
$rtssInfo = $rtssOutJson | ConvertFrom-Json

$omenOutJson = & (Join-Path $repoRoot 'plugins\omen-fan\build.ps1') -OutPackagesDir $packagesDir | Out-String
$omenInfo = $omenOutJson | ConvertFrom-Json

$prevPluginsMap = @{}
$prevDriversMap = @{}
$prevThemesMap = @{}
$prevCatalogPath = Join-Path $repoRoot 'catalog.json'
if (-not $RefreshReleaseHashes -and (Test-Path -LiteralPath $prevCatalogPath -PathType Leaf)) {
    try {
        $prevCatalog = Get-Content -LiteralPath $prevCatalogPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($p in @($prevCatalog.plugins)) {
            $prevPluginsMap["$($p.id)@$($p.version)"] = $p
        }
        foreach ($d in @($prevCatalog.drivers)) {
            $prevDriversMap["$($d.id)@$($d.version)"] = $d
        }
        foreach ($t in @($prevCatalog.themes)) {
            $prevThemesMap["$($t.id)@$($t.version)"] = $t
        }
    } catch {}
}

$driverPackages = @()
$driversDir = Join-Path $repoRoot 'drivers'
if (Test-Path -LiteralPath $driversDir -PathType Container) {
    $driverDirs = Get-ChildItem -LiteralPath $driversDir -Directory | Sort-Object Name
    foreach ($dir in $driverDirs) {
        $manifestPath = Join-Path $dir.FullName 'plugin.json'
        $buildScript = Join-Path $dir.FullName 'build.ps1'
        if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf) -or -not (Test-Path -LiteralPath $buildScript -PathType Leaf)) {
            continue
        }
        $meta = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $drvJson = & $buildScript -OutPackagesDir $packagesDir | Out-String
        $drvInfo = $drvJson | ConvertFrom-Json
        $dKey = "$($drvInfo.Id)@$($drvInfo.Version)"
        $remoteSha = [string]$drvInfo.Sha256
        $remoteSize = [int64]$drvInfo.Size
        if (-not $RefreshReleaseHashes -and $prevDriversMap.ContainsKey($dKey)) {
            $remoteSha = [string]$prevDriversMap[$dKey].sha256
            $remoteSize = [int64]$prevDriversMap[$dKey].size
        }
        $driverPackages += [PSCustomObject]@{
            Meta         = $meta
            Id           = [string]$drvInfo.Id
            Version      = [string]$drvInfo.Version
            ZipName      = [System.IO.Path]::GetFileName($drvInfo.ZipPath)
            LocalSha256  = [string]$drvInfo.Sha256
            LocalSize    = [int64]$drvInfo.Size
            RemoteSha256 = $remoteSha
            RemoteSize   = $remoteSize
        }
    }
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

    $driverEntries = @()
    foreach ($dp in $driverPackages) {
        $drvUrl = if ($Local) { "packages/$($dp.ZipName)" } else { "$ReleaseBaseUrl/$($dp.Id)-v$($dp.Version)/$($dp.ZipName)" }
        $drvMeta = $dp.Meta
        $drvEntry = [ordered]@{
            id              = $dp.Id
            name            = [string]$drvMeta.name
            description     = [string]$drvMeta.description
            version         = $dp.Version
            category        = 'device-driver'
            runtime         = [string]$drvMeta.runtime
            role            = [string]$(if ($drvMeta.role) { $drvMeta.role } else { 'primary-cooler' })
            deviceFamily    = [string]$drvMeta.driver.deviceFamily
            transport       = [string]$drvMeta.driver.transport
            uiSlot          = [string]$(if ($drvMeta.uiSlot) { $drvMeta.uiSlot } else { 'none' })
            platform        = [string]$(if ($drvMeta.platform) { $drvMeta.platform } else { 'any' })
            minCoreVersion  = [string]$(if ($drvMeta.minCoreVersion) { $drvMeta.minCoreVersion } else { '3.1.0' })
            protocolVersion = [int]$(if ($drvMeta.protocolVersion) { $drvMeta.protocolVersion } else { 1 })
            hostApiVersion  = [int]$(if ($drvMeta.hostApiVersion) { $drvMeta.hostApiVersion } else { 1 })
            author          = [string]$(if ($drvMeta.author) { $drvMeta.author } else { 'Eureka-o' })
            homepage        = [string]$(if ($drvMeta.homepage) { $drvMeta.homepage } else { 'https://github.com/Eureka-o/FanControl-Plugins' })
            downloadUrl     = $drvUrl
            sha256          = $(if ($Local) { $dp.LocalSha256 } else { $dp.RemoteSha256 })
            size            = $(if ($Local) { $dp.LocalSize } else { $dp.RemoteSize })
            capabilities    = @($drvMeta.capabilities)
        }
        if ($drvMeta.driver -and $drvMeta.driver.hardwareMatch) {
            $drvEntry['hardwareMatch'] = $drvMeta.driver.hardwareMatch
        }
        $drvEntry['tags'] = @([string]$drvMeta.driver.deviceFamily, [string]$drvMeta.driver.transport, 'device-driver')
        $drvEntry['restartRequired'] = $false
        $driverEntries += $drvEntry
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
        drivers       = $driverEntries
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
