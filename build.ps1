param(
  [ValidateSet('all', 'firefox', 'chrome')]
  [string]$Target = 'all'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$distRoot = Join-Path $root 'dist'
$srcDir = Join-Path $root 'src'
$localesDir = Join-Path $root '_locales'

function Create-PosixZip([string]$sourceDir, [string]$zipPath) {
  if (Test-Path $zipPath) {
    Remove-Item -Path $zipPath -Force
  }
  $resolvedSource = (Resolve-Path $sourceDir).Path.TrimEnd('\', '/')
  $zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    Get-ChildItem -Path $resolvedSource -Recurse -File | ForEach-Object {
      $relative = $_.FullName.Substring($resolvedSource.Length + 1) -replace '\\', '/'
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip,
        $_.FullName,
        $relative,
        [System.IO.Compression.CompressionLevel]::Optimal
      ) | Out-Null
    }
  } finally {
    $zip.Dispose()
  }
}

function Build-Target([string]$name, [string]$manifestFile) {
  $outDir = Join-Path $distRoot $name
  if (Test-Path $outDir) {
    Remove-Item -Path $outDir -Recurse -Force
  }
  New-Item -ItemType Directory -Path $outDir -Force | Out-Null

  Copy-Item -Path $srcDir -Destination (Join-Path $outDir 'src') -Recurse -Force
  Copy-Item -Path $localesDir -Destination (Join-Path $outDir '_locales') -Recurse -Force
  Copy-Item -Path (Join-Path $root $manifestFile) -Destination (Join-Path $outDir 'manifest.json') -Force

  $zipPath = Join-Path $distRoot "proxy-switch-$name.zip"
  Create-PosixZip -sourceDir $outDir -zipPath $zipPath

  Write-Host "Built $name -> $outDir"
  Write-Host "Packaged $name -> $zipPath"
}

if ($Target -eq 'all' -or $Target -eq 'firefox') {
  Build-Target -name 'firefox' -manifestFile 'manifest.firefox.json'
}

if ($Target -eq 'all' -or $Target -eq 'chrome') {
  Build-Target -name 'chrome' -manifestFile 'manifest.chrome.json'
}
