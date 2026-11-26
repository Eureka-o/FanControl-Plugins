param(
    [string]$ReleaseBaseUrl = "https://github.com/Eureka-o/FanControl-Plugins/releases/download"
)

$ErrorActionPreference = 'Stop'

$repoRoot = [System.IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $PSCommandPath) '..'))
$distRoot = Join-Path $repoRoot 'dist'
$packagesDir = Join-Path $distRoot 'packages'
New-Item -ItemType Directory -Path $packagesDir -Force | Out-Null

$rtssOutJson = & (Join-Path $repoRoot 'plugins\rtss-osd\build.ps1') -OutPackagesDir $packagesDir | Out-String
$rtssInfo = $rtssOutJson | ConvertFrom-Json

$omenOutJson = & (Join-Path $repoRoot 'plugins\omen-fan\build.ps1') -OutPackagesDir $packagesDir | Out-String
$omenInfo = $omenOutJson | ConvertFrom-Json

$updatedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')

function New-CatalogObject {
    param([bool]$Local)

    $rtssZipName = [System.IO.Path]::GetFileName($rtssInfo.ZipPath)
    $omenZipName = [System.IO.Path]::GetFileName($omenInfo.ZipPath)

    $rtssUrl = if ($Local) { "packages/$rtssZipName" } else { "$ReleaseBaseUrl/rtss-osd-v$($rtssInfo.Version)/$rtssZipName" }
    $omenUrl = if ($Local) { "packages/$omenZipName" } else { "$ReleaseBaseUrl/omen-fan-v$($omenInfo.Version)/$omenZipName" }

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
                description     = 'HP OMEN 笔记本双风扇独立曲线、手动调速、一键强冷与硬件状态控制插件'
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
                capabilities    = @('status', 'fan-control', 'system-telemetry')
                tags            = @('omen', 'hp', 'fan-curve')
                restartRequired = $false
            }
        )
        themes        = @()
    }
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$remoteCatalogPath = Join-Path $repoRoot 'catalog.json'
$localCatalogPath = Join-Path $distRoot 'catalog.local.json'

[System.IO.File]::WriteAllText($remoteCatalogPath, ((New-CatalogObject -Local $false) | ConvertTo-Json -Depth 6) + "`n", $utf8NoBom)
[System.IO.File]::WriteAllText($localCatalogPath, ((New-CatalogObject -Local $true) | ConvertTo-Json -Depth 6) + "`n", $utf8NoBom)

Write-Host "Built marketplace packages & catalogs:"
Write-Host "  Remote catalog: $remoteCatalogPath"
Write-Host "  Local catalog : $localCatalogPath"
