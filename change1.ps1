# change5.ps1 - Items cards: background icon par blur, aur icon box responsive + hover effect. Sirf frontend (CSS).
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change5.ps1
# Blur kam / zyada:             powershell -ExecutionPolicy Bypass -File .\change5.ps1 -Blur 3
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change5.ps1 -Undo
param(
    [ValidateRange(1,8)][int]$Blur = 2,
    [switch]$Undo
)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$css  = Join-Path $root 'frontend/src/index.css'
if (-not (Test-Path -LiteralPath $css)) { throw "File nahi mili: $css (Code2 folder se chalayein)" }

$start = '/* change5-icons:start */'
$end   = '/* change5-icons:end */'
$text  = [IO.File]::ReadAllText($css, $utf8)
$pattern = '(\r?\n)*' + [regex]::Escape($start) + '[\s\S]*?' + [regex]::Escape($end) + '(\r?\n)?'
$had   = [regex]::IsMatch($text, $pattern)
$text  = [regex]::Replace($text, $pattern, "`n")

if ($Undo) {
    if (-not $had) { Write-Host 'Change laga hua nahi hai.'; return }
    [IO.File]::WriteAllText($css, $text, $utf8)
    Write-Host 'Undo ho gaya.' -ForegroundColor Green
    return
}

$block = @'
/* change5-icons:start */
/* Background wala bara icon: blur (icon box aur graph par asar nahi) */
.items-fp .fp-card :is(svg.lucide, img):not(.fp-card-icon, .fp-card-icon *) {
  filter: blur(__BLUR__px);
  pointer-events: none;
}
/* Label ke sath wala icon box: screen ke hisab se size */
.items-fp .fp-card .fp-card-icon {
  width: clamp(34px, 2.8vw, 48px) !important;
  height: auto !important;
  aspect-ratio: 1 / 1;
  border-radius: 30% !important;
  transition: transform .25s ease, border-radius .25s ease, box-shadow .25s ease;
}
.items-fp .fp-card .fp-card-icon :is(svg, img) {
  width: 48% !important;
  height: 48% !important;
}
/* Hover par box gol ho kar thora bara hota hai */
.items-fp .fp-card:hover .fp-card-icon {
  transform: scale(1.08);
  border-radius: 50% !important;
  box-shadow: 0 0 0 4px rgba(127, 127, 127, .18);
}
@media (prefers-reduced-motion: reduce) {
  .items-fp .fp-card .fp-card-icon { transition: none; }
  .items-fp .fp-card:hover .fp-card-icon { transform: none; }
}
/* change5-icons:end */
'@
$block = $block.Replace('__BLUR__', "$Blur").Replace("`r`n", "`n")

[IO.File]::WriteAllText($css, $text.TrimEnd() + "`n`n" + $block + "`n", $utf8)
Write-Host 'Done! Browser mein Ctrl+F5 karein.' -ForegroundColor Green