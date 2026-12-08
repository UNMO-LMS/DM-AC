# Code2\export-code.ps1
# Usage:
#   .\export-code.ps1
#   .\export-code.ps1 -Output "my-code.txt" -MaxFileKB 500
#   .\export-code.ps1 -IncludeEnv

param(
    [string]$Output  = "code-export.txt",
    [int]$MaxFileKB  = 300,
    [switch]$IncludeEnv
)

$ErrorActionPreference = "Stop"
$root    = $PSScriptRoot
$outFile = Join-Path $root $Output

$excludeDirs = @(
    "node_modules", ".git", "dist", "build", ".vite", "coverage",
    "test-results", "uploads", "output", "tmp", ".next", ".cache",
    "mariadb", "mariadb-data", "playwright-report"
)

$includeExt = @(
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".sql",
    ".html", ".css", ".md", ".ps1", ".sh", ".yml", ".yaml", ".conf",
    ".py", ".template", ".txt"
)

$excludeFiles = @("package-lock.json", "yarn.lock", "eng.traineddata", $Output)

Write-Host "`n==> Scanning: $root" -ForegroundColor Cyan

$files = New-Object System.Collections.Generic.List[System.IO.FileInfo]

foreach ($f in (Get-ChildItem -Path $root -Recurse -File -Force)) {
    $rel = $f.FullName.Substring($root.Length).TrimStart('\')
    $segments = $rel.Split('\')

    # folder exclude (aakhri segment file ka naam hai, usay skip karke dekho)
    $dirSegs = if ($segments.Count -gt 1) { $segments[0..($segments.Count - 2)] } else { @() }
    $skipDir = $false
    foreach ($s in $dirSegs) { if ($excludeDirs -contains $s) { $skipDir = $true; break } }
    if ($skipDir) { continue }

    if ($excludeFiles -contains $f.Name) { continue }

    $isEnv = ($f.Name -like ".env*") -or ($f.Name -like "*.env") -or ($f.Name -like "*.env.*")
    if ($isEnv) {
        if ($IncludeEnv) { $files.Add($f) }
        continue
    }

    if ($includeExt -contains $f.Extension.ToLower()) { $files.Add($f) }
}

$files = $files | Sort-Object FullName
Write-Host "    Files found: $($files.Count)" -ForegroundColor Green

if ($files.Count -eq 0) {
    Write-Host "    [ERROR] Koi file nahi mili. Script ko Code2 folder ke andar chalayen." -ForegroundColor Red
    exit 1
}

$utf8 = New-Object System.Text.UTF8Encoding($false)
$sw   = New-Object System.IO.StreamWriter($outFile, $false, $utf8)
$skipped = 0

try {
    $sw.WriteLine("# Code Export")
    $sw.WriteLine("# Root     : $root")
    $sw.WriteLine("# Exported : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
    $sw.WriteLine("# Files    : $($files.Count)")
    $sw.WriteLine("")
    $sw.WriteLine("## FILE LIST")
    foreach ($f in $files) {
        $sw.WriteLine("  " + $f.FullName.Substring($root.Length).TrimStart('\'))
    }
    $sw.WriteLine("")

    $i = 0
    foreach ($f in $files) {
        $i++
        $rel = $f.FullName.Substring($root.Length).TrimStart('\')
        if ($i % 100 -eq 0) { Write-Host "    ... $i / $($files.Count)" }

        $sw.WriteLine("")
        $sw.WriteLine("=" * 100)
        $sw.WriteLine("FILE: $rel")
        $sw.WriteLine("SIZE: $([math]::Round($f.Length / 1KB, 1)) KB")
        $sw.WriteLine("=" * 100)

        if ($f.Length -gt ($MaxFileKB * 1KB)) {
            $sw.WriteLine("[SKIPPED: file bohat bari hai (> $MaxFileKB KB)]")
            $skipped++
            continue
        }

        try {
            $content = [System.IO.File]::ReadAllText($f.FullName)
            if ($content.Contains([string][char]0)) {
                $sw.WriteLine("[SKIPPED: binary file]")
                $skipped++
                continue
            }
            $sw.WriteLine($content)
        } catch {
            $sw.WriteLine("[ERROR reading file: $($_.Exception.Message)]")
            $skipped++
        }
    }
}
finally {
    $sw.Close()
}

$sizeMB = [math]::Round((Get-Item $outFile).Length / 1MB, 2)
Write-Host "`n=====================================" -ForegroundColor Yellow
Write-Host " Done!" -ForegroundColor Yellow
Write-Host " Output  : $outFile" -ForegroundColor Yellow
Write-Host " Files   : $($files.Count) (skipped: $skipped)" -ForegroundColor Yellow
Write-Host " Size    : $sizeMB MB" -ForegroundColor Yellow
Write-Host "=====================================" -ForegroundColor Yellow