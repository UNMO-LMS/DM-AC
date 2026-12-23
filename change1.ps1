# change5 - 3D Models header: subtitle ki jagah (i) button. change3 ke baad chalayein. Sirf frontend.
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change5.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$tab = Join-Path $root 'frontend\src\components\items\detail\ItemDetailCadTab.tsx'
$card = Join-Path $root 'frontend\src\pages\inventory-v2\components\InventoryV2SectionCard.tsx'
if (-not (Test-Path $tab) -or -not (Test-Path $card)) { throw "Files nahi milin. Script Code2 folder se chalayein." }
$utf8 = New-Object System.Text.UTF8Encoding($false)
function ReadLf($p) { [IO.File]::ReadAllText($p).Replace("`r`n", "`n") }
function Swap($text, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if (-not $text.Contains($old)) { throw "Code match nahi hua: $old" }
  $text.Replace($old, $new)
}

# Step 1: card ka title button bhi le sake
$c = ReadLf $card
$cNew = $null
if ($c.Contains('  title: string;')) { $cNew = Swap $c '  title: string;' '  title: React.ReactNode;' }

# Step 2: subtitle hata kar (i) button
$t = ReadLf $tab
$tNew = $null
if (-not $t.Contains('cad-info')) {
  $tNew = Swap $t "        subtitle=`"STEP (.stp) files, for example exported from Fusion 360`"`n" ''
  $tNew = Swap $tNew '        title={`3D Models (${models.length})`}' '        title={
          <span className="flex items-center gap-2">
            3D Models ({models.length})
            <span className="group relative inline-flex">
              <button
                type="button"
                aria-label="About 3D Models"
                aria-describedby="cad-info"
                className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
              >
                i
              </button>
              <span
                id="cad-info"
                role="tooltip"
                className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
              >
                STEP (.stp) files, for example exported from Fusion 360.
              </span>
            </span>
          </span>
        }'
}

foreach ($pair in @(@($card, $cNew), @($tab, $tNew))) {
  if ($pair[1]) {
    Copy-Item $pair[0] ($pair[0] + '.bak') -Force
    [IO.File]::WriteAllText($pair[0], $pair[1], $utf8)
  }
}
Write-Host "change5 apply ho gaya." -ForegroundColor Green

if (-not $NoBuild) {
  Push-Location (Join-Path $root 'frontend')
  try {
    npx vite build
    if ($LASTEXITCODE -ne 0) { throw "Build fail hua. Upar wala error bhej dein." }
  } finally { Pop-Location }
}