<#
  change1.ps1  -  Sync ke baad safai + commit + push (Code2 folder mein rakho)

  Usage:
    .\change1.ps1 -DryRun     # sirf dikhao, kuch change nahi
    .\change1.ps1             # exclude + check + pooch kar commit + push
    .\change1.ps1 -Yes        # bina poochay
    .\change1.ps1 -NoPush     # commit karo, push mat karo
    .\change1.ps1 -Message "meri message"
#>
param(
  [switch]$DryRun,
  [switch]$Yes,
  [switch]$NoPush,
  [string]$Message = "Sync from Staging",
  [string]$Branch  = "staging-sync"
)

$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
Set-Location -LiteralPath $root

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Host "git nahi mila." -ForegroundColor Red; return }
if (-not (Test-Path .git)) { Write-Host "Yahan .git nahi hai. Code2 folder mein chalao." -ForegroundColor Red; return }

# 1. Branch check
$cur = (git rev-parse --abbrev-ref HEAD).Trim()
Write-Host "Branch: $cur" -ForegroundColor Cyan
if ($cur -ne $Branch) {
  Write-Host "Ghalat branch! '$Branch' honi chahiye, abhi '$cur' hai. Pehle: git checkout $Branch" -ForegroundColor Red
  return
}

# 2. Exclude list (sirf local, repo mein nahi jati)
$excludeLines = @(
  'staging-backup-*/', 'tmp/', 'output/', 'backend/output/', 'frontend/test-results/',
  'Guide-DataBase-Backup/', 'Guide-DataBase-Backup-old/',
  'eng.traineddata', 'backend/eng.traineddata',
  'backend/scripts/*.pdf', 'backend/scripts/live-insert-processes*.sql',
  'backend/public/dashboard/views/*.backup',
  'Black and White*.png', 'red SI.png',
  'frontend/src/assets/inventory/COC-*.pdf',
  'backend/src/__tests__/fixtures/balloon-drawings/*.pdf',
  'move-to-mrp.ps1', 'push-latest.ps1', 'staging-to-code2.ps1',
  'change1.ps1', 'compare-*.ps1', 'compare-report-*.txt'
)
$exFile = Join-Path $root '.git\info\exclude'
New-Item -ItemType Directory -Force -Path (Split-Path $exFile) | Out-Null
$existing = if (Test-Path $exFile) { @(Get-Content -LiteralPath $exFile) } else { @() }
$toAdd = @($excludeLines | Where-Object { $existing -notcontains $_ })

Write-Host "`n[1] Exclude list: $($toAdd.Count) nayi lines" -ForegroundColor Green
if ($DryRun) {
  $toAdd | ForEach-Object { Write-Host "   + $_" }
} elseif ($toAdd.Count) {
  Add-Content -LiteralPath $exFile -Value $toAdd
  Write-Host "   .git\info\exclude update ho gayi."
}

# 3. Deploy workflow dekho
$wf = Join-Path $root '.github\workflows\deploy-vps.yml'
Write-Host "`n[2] Deploy workflow check" -ForegroundColor Green
if (Test-Path $wf) {
  Get-Content -LiteralPath $wf | Select-Object -First 25 | ForEach-Object { Write-Host "   $_" -ForegroundColor DarkGray }
  $txt = Get-Content -LiteralPath $wf -Raw
  if ($txt -match "staging-sync" -or $txt -match "'\*\*'" -or $txt -match '"\*\*"') {
    Write-Host "   WARNING: workflow is branch par chal sakti hai! Push se pehle dekh lo." -ForegroundColor Red
  } else {
    Write-Host "   staging-sync ka zikr nahi mila. Phir bhi 'on:' / 'branches:' ek baar khud dekh lo." -ForegroundColor Yellow
  }
} else { Write-Host "   deploy-vps.yml nahi mili." }

if ($DryRun) {
  Write-Host "`n[DRY RUN] Status (exclude lagne se pehle ka):" -ForegroundColor Magenta
  git status --short | Select-Object -First 40
  Write-Host "`n[DRY RUN] Kuch change nahi kiya." -ForegroundColor Magenta
  return
}

# 4. Add + safety check
git add -A
$staged = @(git diff --cached --name-only)
Write-Host "`n[3] Staged files: $($staged.Count)" -ForegroundColor Green
if ($staged.Count -eq 0) { Write-Host "Commit karne ko kuch nahi." -ForegroundColor Yellow; return }

$bad = New-Object System.Collections.Generic.List[string]
foreach ($f in $staged) {
  $leaf = Split-Path $f -Leaf
  if (($leaf -eq '.env' -or $leaf -like '.env.*') -and $leaf -notlike '*.example' -and $leaf -notlike '*.template') { $bad.Add("SECRET  $f") }
  elseif ($leaf -match '\.(pem|key|pfx|p12)$') { $bad.Add("KEY     $f") }
  elseif (Test-Path -LiteralPath $f) {
    if ((Get-Item -LiteralPath $f).Length -gt 50MB) { $bad.Add("BADI(>50MB) $f") }
  }
}
if ($bad.Count) {
  git reset -q
  Write-Host "`nRUK GAYI! Ye files commit nahi honi chahiyen:" -ForegroundColor Red
  $bad | ForEach-Object { Write-Host "   $_" -ForegroundColor Red }
  Write-Host "Inhein .git\info\exclude mein daalo ya hata do, phir dobara chalao. (Staging undo ho gayi)" -ForegroundColor Yellow
  return
}

$byTop = $staged | Group-Object { ($_ -split '/')[0] } | Sort-Object Count -Descending
$byTop | Select-Object -First 15 | ForEach-Object { Write-Host ("   {0,5}  {1}" -f $_.Count, $_.Name) }
Write-Host "   Secrets/keys/badi files: koi nahi. OK." -ForegroundColor Green

if (-not $Yes) {
  $a = Read-Host "`nCommit$(if (-not $NoPush) { ' + push' }) karun? (y/n)"
  if ($a -notmatch '^(y|yes)$') { git reset -q; Write-Host "Cancelled (staging undo)."; return }
}

# 5. Commit + push
git commit -m $Message
if ($LASTEXITCODE -ne 0) { Write-Host "Commit fail." -ForegroundColor Red; return }

if ($NoPush) { Write-Host "`nCommit ho gaya. Push nahi kiya (-NoPush)." -ForegroundColor Green; return }
git push -u origin $Branch
if ($LASTEXITCODE -eq 0) { Write-Host "`nDONE. Push ho gaya: origin/$Branch" -ForegroundColor Green }
else { Write-Host "`nPush fail. Upar ka error dekho." -ForegroundColor Red }