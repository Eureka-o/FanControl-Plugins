param(
    [Parameter(Mandatory = $true)]
    [string]$SourceDir,
    [Parameter(Mandatory = $true)]
    [string]$OutDir
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $SourceDir -PathType Container)) {
    throw "SourceDir not found: $SourceDir"
}

$resolvedSource = (Resolve-Path -LiteralPath $SourceDir).Path
$pluginManifest = Join-Path $resolvedSource 'plugin.json'
$themeManifest = Join-Path $resolvedSource 'theme.json'

if (Test-Path -LiteralPath $pluginManifest -PathType Leaf) {
    $pkg = Get-Content -LiteralPath $pluginManifest -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $pkg.id -or -not $pkg.version) {
        throw "plugin.json must specify id and version"
    }
    $platformSuffix = if ($pkg.platform) { "-$($pkg.platform)" } else { "" }
    $zipName = "$($pkg.id)-v$($pkg.version)$platformSuffix.zip"
} elseif (Test-Path -LiteralPath $themeManifest -PathType Leaf) {
    $themeCss = Join-Path $resolvedSource 'theme.css'
    if (-not (Test-Path -LiteralPath $themeCss -PathType Leaf)) {
        throw "theme package must include theme.css"
    }
    $pkg = Get-Content -LiteralPath $themeManifest -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $pkg.id -or -not $pkg.version) {
        throw "theme.json must specify id and version"
    }
    $zipName = "$($pkg.id)-v$($pkg.version).zip"
} else {
    throw "SourceDir must contain plugin.json or theme.json"
}

New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$destZip = Join-Path (Resolve-Path -LiteralPath $OutDir).Path $zipName
if (Test-Path -LiteralPath $destZip) {
    Remove-Item -LiteralPath $destZip -Force
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$rootFull = $resolvedSource.TrimEnd([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
$compressed = $false
for ($attempt = 1; $attempt -le 4; $attempt++) {
    try {
        if (Test-Path -LiteralPath $destZip) {
            Remove-Item -LiteralPath $destZip -Force -ErrorAction SilentlyContinue
        }
        $zipStream = [System.IO.File]::Open($destZip, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
        try {
            $archive = New-Object System.IO.Compression.ZipArchive($zipStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
            try {
                foreach ($file in (Get-ChildItem -LiteralPath $rootFull -Recurse -File | Sort-Object FullName)) {
                    $relativePath = $file.FullName.Substring($rootFull.Length + 1).Replace('\', '/')
                    $entry = $archive.CreateEntry($relativePath, [System.IO.Compression.CompressionLevel]::Optimal)
                    $entry.LastWriteTime = $file.LastWriteTime
                    $entryStream = $entry.Open()
                    try {
                        $fileStream = [System.IO.File]::Open($file.FullName, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
                        try {
                            $fileStream.CopyTo($entryStream)
                        } finally {
                            $fileStream.Dispose()
                        }
                    } finally {
                        $entryStream.Dispose()
                    }
                }
            } finally {
                $archive.Dispose()
            }
        } finally {
            $zipStream.Dispose()
        }
        $compressed = $true
        break
    } catch {
        if ($attempt -eq 4) { throw }
        Start-Sleep -Milliseconds 700
    }
}
if (-not $compressed) {
    throw "Failed to create archive $destZip"
}

$hash = (Get-FileHash -LiteralPath $destZip -Algorithm SHA256).Hash.ToLowerInvariant()
$size = (Get-Item -LiteralPath $destZip).Length

[PSCustomObject]@{
    ZipPath = $destZip
    Id      = $pkg.id
    Version = $pkg.version
    Sha256  = $hash
    Size    = $size
} | ConvertTo-Json -Depth 4
