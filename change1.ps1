# change1.ps1 - DashboardOverview merge conflict fix (frontend only)
# Keeps the new HEAD dashboard and adds MyWorkCard from origin/staging as a board card.
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$overview = Join-Path $root "frontend\src\pages\dashboard\DashboardOverview.tsx"
$board    = Join-Path $root "frontend\src\components\dashboard\DashboardBoard.tsx"
$myWork   = Join-Path $root "frontend\src\components\dashboard\MyWorkCard.tsx"

foreach ($f in @($overview, $board, $myWork)) {
  if (-not (Test-Path $f)) { throw "File not found: $f  (run from project root, with the staging merge in progress)" }
}

function Read-Lf($path) { [IO.File]::ReadAllText($path).Replace("`r`n", "`n") }
function Swap-Once($text, $find, $new, $label) {
  $i = $text.IndexOf($find, [StringComparison]::Ordinal)
  if ($i -lt 0) { throw "Anchor not found: $label. No file was changed." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $find.Length)
}

# ---------- 1) DashboardOverview.tsx ----------
$ov = Read-Lf $overview

# keep the HEAD side of every conflict block
$pattern = '(?ms)^<<<<<<< [^\n]*\n(.*?)(?:^\|\|\|\|\|\|\| [^\n]*\n.*?)?^=======\n.*?^>>>>>>> [^\n]*(?:\n|\z)'
$count = [regex]::Matches($ov, $pattern).Count
$ov = [regex]::Replace($ov, $pattern, '$1')
if ($ov -match '(?m)^(<<<<<<<|>>>>>>>) ') { throw "Unresolved conflict marker left. No file was changed." }

if ($ov -notmatch 'components/dashboard/MyWorkCard') {
  $a = 'import { DashboardHero } from "../../components/dashboard/DashboardHero";'
  $ov = Swap-Once $ov $a ($a + "`n" + 'import { MyWorkCard } from "../../components/dashboard/MyWorkCard";') "DashboardHero import"
}
if ($ov -notmatch '<DashWidget id="mywork"') {
  $a = '<DashWidget id="shop" span={12}>'
  $widget = "<DashWidget id=`"mywork`" span={12}>`n          <MyWorkCard />`n</DashWidget>`n"
  $ov = Swap-Once $ov $a ($widget + $a) "shop widget"
}

# ---------- 2) DashboardBoard.tsx (register the new card) ----------
$bd = Read-Lf $board
if ($bd -match '(?m)^(<<<<<<<|>>>>>>>) ') { throw "DashboardBoard.tsx also has conflicts. Send me that file." }

if ($bd -notmatch 'mywork:') {
  $bd = Swap-Once $bd 'hello: "Hello card",' 'mywork: "My work", hello: "Hello card",' "NAMES"

  # fresh / re-aligned layouts: My work is always first and full width
  $a = 'const used = out.map(([id]) => id);'
  $bd = Swap-Once $bd $a ('if (ids.includes("mywork") && !out.some(([id]) => id === "mywork")) out.push(["mywork", 12]);' + "`n  " + $a) "pack()"

  # existing saved layouts in localStorage: add the card one time only
  $migrate = @'
if (!localStorage.getItem("ampra.dashboard.mywork")) {
        if (![...s.top.items, ...s.bottom.items].some(([x]: Item) => x === "mywork")) s.bottom.items.unshift(["mywork", 12]);
        localStorage.setItem(KEY, JSON.stringify(s));
        localStorage.setItem("ampra.dashboard.mywork", "1");
      }
      return s;
'@.Replace("`r`n", "`n")
  $bd = Swap-Once $bd 'return s;' $migrate "load()"
}

# ---------- write only after every check passed ----------
[IO.File]::WriteAllText($overview, $ov, $utf8)
[IO.File]::WriteAllText($board, $bd, $utf8)

Write-Host "Done. Conflict blocks resolved: $count" -ForegroundColor Green
$ErrorActionPreference = "Continue"
$left = git diff --name-only --diff-filter=U 2>$null | Where-Object { $_ -notlike "*DashboardOverview.tsx" }
if ($left) {
  Write-Host "Other files still in conflict:" -ForegroundColor Yellow
  $left | ForEach-Object { Write-Host "  $_" }
}