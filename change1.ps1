# change8.ps1 - fix staging-to-code2.ps1 (git CRLF warning crash + dist/uploads false conflicts). Run from the Code2 folder.
param([string]$Target = 'staging-to-code2.ps1')
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $Target)) { $Target = 'sync-staging.ps1' }
if (-not (Test-Path $Target)) { throw 'staging-to-code2.ps1 / sync-staging.ps1 not found - run from the Code2 folder' }
$path = (Resolve-Path $Target).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [IO.File]::ReadAllText($path)
$crlf = $raw.Contains("`r`n")
$code = $raw.Replace("`r`n", "`n")

if ($code.Contains('$ErrorActionPreference = $prev')) { Write-Host 'Already fixed, nothing to do.' -ForegroundColor Yellow; return }

function Swap([string]$old, [string]$new) {
    $n = ($script:code.Split([string[]]@($old), [StringSplitOptions]::None)).Count - 1
    if ($n -ne 1) { throw "expected 1 match, found $n for: $old  (file not changed)" }
    $script:code = $script:code.Replace($old, $new)
}

# 1) the crash: git writes a CRLF warning to stderr, and 'Stop' turned it into a terminating error
Swap '  $txt = & git diff --no-index --ignore-cr-at-eol --ignore-space-at-eol --unified=0 --no-color -- $a $b 2>$null' @'
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $txt = & git diff --no-index --ignore-cr-at-eol --ignore-space-at-eol --unified=0 --no-color -- $a $b 2>$null
  $ErrorActionPreference = $prev
'@.TrimEnd()

# 2) generated / user-data folders are not code: no more false conflicts for backend\dist, frontend\dist, uploads
Swap "`$SkipDirs  = @('.git', 'node_modules')" "`$SkipDirs  = @('.git', 'node_modules', 'dist', 'uploads')"

# 3) build cache files
Swap "  if (`$n -like 'compare-report-*.txt') { return `$true }" "  if (`$n -like 'compare-report-*.txt') { return `$true }`n  if (`$n -like '*.tsbuildinfo') { return `$true }"

Copy-Item -LiteralPath $path -Destination "$path.bak" -Force
if ($crlf) { $code = $code.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($path, $code, $utf8)
Write-Host "Fixed $Target (old copy saved as $Target.bak)" -ForegroundColor Green
Write-Host "Next time: .\$Target -DryRun   then   .\$Target"