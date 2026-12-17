# change3.ps1 - "Temporary Item" header tag saaf nazar aaye (white text on light header fix)
# Sirf frontend CSS. Code2 folder se:  .\change3.ps1        Undo:  .\change3.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$file = Join-Path (Get-Location).Path 'frontend\src\index.css'
if (-not (Test-Path $file)) { throw 'index.css nahi mili. Code2 folder se chalao.' }
$text = [System.IO.File]::ReadAllText($file, $utf8)
$start = '/* change3-temp-tag:begin */'
$end = '/* change3-temp-tag:end */'

if ($Undo) {
  $pattern = '(\r?\n)?' + [regex]::Escape($start) + '[\s\S]*?' + [regex]::Escape($end) + '(\r?\n)?'
  [System.IO.File]::WriteAllText($file, [regex]::Replace($text, $pattern, ''), $utf8)
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow; return
}
if ($text.Contains($start)) { Write-Host '[skip] Pehle se applied hai' -ForegroundColor Cyan; return }

$css = @'
/* change3-temp-tag:begin */
html body .q-catalog-item-card .q-cat-header .q-temp-item-header-tag {
  color: #a00000 !important;
  background: rgba(160, 0, 0, 0.08) !important;
  border: 1px solid rgba(160, 0, 0, 0.3) !important;
  font-size: 10px !important;
  line-height: 14px !important;
}
/* change3-temp-tag:end */
'@
$nl = "`n"; if ($text.Contains("`r`n")) { $nl = "`r`n" }
$css = $css.Replace("`r`n", "`n").Replace("`n", $nl)
[System.IO.File]::WriteAllText($file, $text + $nl + $css + $nl, $utf8)
Write-Host '[ok] frontend\src\index.css' -ForegroundColor Green