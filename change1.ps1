# change1 - Internal notes card ke upar gap (sirf frontend)
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change1.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { throw 'frontend\src nahi mila. Script Code2 folder se chalayein.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
$missing = New-Object System.Collections.ArrayList

# Pehle sab edits memory mein; koi ek bhi na mile to kuch bhi save nahi hoga.
function Swap([string]$rel, [string]$old, [string]$new) {
  # Script ASCII hai; long dash yahan banta hai taake Windows encoding kharab na kare.
  $old = $old.Replace('{EMDASH}', [string][char]0x2014); $new = $new.Replace('{EMDASH}', [string][char]0x2014)
  $old = $old.Replace('{ELLIPSIS}', [string][char]0x2026); $new = $new.Replace('{ELLIPSIS}', [string][char]0x2026)
  $old = $old.Replace('{ELLIPSIS}', [string][char]0x2026); $new = $new.Replace('{ELLIPSIS}', [string][char]0x2026)
  if (-not $script:files.ContainsKey($rel)) {
    $path = Join-Path $root $rel
    if (-not (Test-Path $path)) { [void]$script:missing.Add("$rel : file nahi mili"); return }
    $raw = [IO.File]::ReadAllText($path, $utf8)
    $script:files[$rel] = @{ path = $path; crlf = $raw.Contains("`r`n"); text = $raw.Replace("`r`n", "`n"); changed = $false }
  }
  $f = $script:files[$rel]
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($f.text.Contains($new)) { return }   # pehle se applied
  if (-not $f.text.Contains($old)) { [void]$script:missing.Add("$rel : " + $old.Split("`n")[0].Trim()); return }
  $f.text = $f.text.Replace($old, $new); $f.changed = $true
}






# Step 1: Internal notes card ke upar gap (baqi cards jitna)
$old = @'
<section className="rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)] overflow-hidden">
          <BomTabSectionHeader
            title="Internal notes"
'@
$new = @'
<section className="mt-4 rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)] overflow-hidden">
          <BomTabSectionHeader
            title="Internal notes"
'@
Swap 'frontend\src\components\items\detail\ItemDetailBomTab.tsx' $old $new

if ($missing.Count -gt 0) {
  Write-Host 'Kuch bhi save nahi hua. Ye code match nahi hua:' -ForegroundColor Red
  $missing | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
  exit 1
}

foreach ($rel in $files.Keys) {
  $f = $files[$rel]
  if (-not $f.changed) { Write-Host "skip (pehle se applied): $rel"; continue }
  $text = $f.text
  if ($f.crlf) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($f.path, $text, $utf8)
  Write-Host "updated: $rel" -ForegroundColor Green
}

# localhost:4000 frontend\dist serve karta hai, is liye build zaroori hai.
if (-not $NoBuild) {
  Write-Host 'Frontend build ho raha hai...' -ForegroundColor Cyan
  Push-Location (Join-Path $root 'frontend')
  try {
    # tsc -b repo ke 3 purane type errors par rukta hai, is liye seedha vite build.
    npx vite build
    if ($LASTEXITCODE -ne 0) { throw 'Build fail hua. Upar wala error bhejein.' }
  } finally { Pop-Location }
}
Write-Host 'Done. Browser mein Ctrl+F5 dabayein.' -ForegroundColor Green