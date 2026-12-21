# change7.ps1 - Items screen: Fulcrum-style compact + responsive UI. Functionality same. Wapas: -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$src = Join-Path (Get-Location).Path 'frontend\src'
$files = @{
  layout = Join-Path $src 'components\items\ItemsCatalogLayoutV2.tsx'
  cards  = Join-Path $src 'components\items\ItemsSummaryCards.tsx'
  cols   = Join-Path $src 'components\items\itemsV2CatalogColumns.tsx'
  css    = Join-Path $src 'index.css'
}
foreach ($f in $files.Values) { if (-not (Test-Path -LiteralPath $f)) { throw "File nahi mili: $f" } }
if ($Undo) {
  foreach ($f in $files.Values) { if (Test-Path -LiteralPath "$f.fp.bak") { Move-Item -LiteralPath "$f.fp.bak" -Destination $f -Force } }
  Write-Host 'Undo ho gaya.' -ForegroundColor Green
  return
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = @{}; $crlf = @{}
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText($files[$k], $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if ($text.css.Contains('items-fp:begin')) { Write-Host 'Pehle se patched hai.' -ForegroundColor Yellow; return }
function Swap([string]$k, [string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n")
  $n = ([regex]::Matches($text[$k], [regex]::Escape($old))).Count
  if ($n -ne 1) { throw "Code match nahi hua ($n) in $k : $old -- koi change save nahi hui." }
  $text[$k] = $text[$k].Replace($old, $new.Replace("`r`n", "`n"))
}

Swap 'layout' '<div className="flex flex-col min-h-0 h-full w-full max-w-[1920px] mx-auto">' '<div className={`flex flex-col min-h-0 h-full w-full max-w-[1920px] mx-auto ${mode === "items-v2" ? "items-fp" : ""}`}>'
Swap 'layout' 'className="flex flex-1 min-w-0 min-h-0 w-full border border-[#E8E8E8]' 'className="fp-split flex flex-1 min-w-0 min-h-0 w-full border border-[#E8E8E8]'

Swap 'cards' 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4 w-full min-w-0' 'fp-cards grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 w-full min-w-0'
Swap 'cards' 'className={`min-h-[77px] ' 'className={`fp-card min-h-[77px] '
Swap 'cards' '<div className={ICON_BOX_CLASS}' '<div className={`fp-card-icon ${ICON_BOX_CLASS}`}'

Swap 'cols' 'w-8 h-8 rounded-full bg-gray-100 border border-[#A00000] ' 'w-[58px] h-9 rounded bg-white border border-[#E7E8E9] '
Swap 'cols' 'className="w-full h-full object-cover" />
              ) : preview' 'className="w-full h-full object-contain" />
              ) : preview'
Swap 'cols' 'width={32}
                  height={32}' 'width={58}
                  height={36}'
Swap 'cols' '<div className="flex justify-center">{inventoryV2TypePill(item.item_type)}</div>' @'
<div className="flex flex-wrap justify-center gap-1">
          {(["make", "buy", "sell"] as const).some((w) => String(item.item_type || "").toLowerCase().includes(w))
            ? (["make", "buy", "sell"] as const)
                .filter((w) => String(item.item_type || "").toLowerCase().includes(w))
                .map((w) => (
                  <span key={w} className={`fp-type fp-type-${w}`}>{w}</span>
                ))
            : inventoryV2TypePill(item.item_type)}
        </div>
'@

$text.css += @'

/* items-fp:begin (change7) - Items screen, Fulcrum style */
.items-fp, .items-fp h3, .items-fp thead, .items-fp td, .items-fp td span, .items-fp input, .items-fp button {
  font-family: Inter, system-ui, Arial, sans-serif !important;
  font-variant-numeric: tabular-nums;
}
.items-fp > div { padding-left: 20px; padding-right: 20px; }
.items-fp > div:first-child { padding-top: 14px; padding-bottom: 8px; }
.items-fp .fp-cards { gap: 8px; }
.items-fp .fp-card { background: #fff !important; border: 1px solid #E5E7E9 !important; border-radius: 8px !important; box-shadow: 0 2px 8px rgba(30,35,45,.06); padding: 12px; }
.items-fp .fp-card-icon { width: 48px; height: 52px; border-radius: 6px; }
.items-fp .fp-card-icon img { filter: brightness(0) invert(1); }
.items-fp .fp-card:nth-child(1) .fp-card-icon { background: #1889A5 !important; }
.items-fp .fp-card:nth-child(2) .fp-card-icon { background: #292675 !important; }
.items-fp .fp-card:nth-child(3) .fp-card-icon { background: #963CB0 !important; }
.items-fp .fp-card:nth-child(4) .fp-card-icon { background: #9277DD !important; }
.items-fp .fp-card:nth-child(5) .fp-card-icon { background: #A5A5A5 !important; }
.items-fp .fp-card-icon + div > div:first-child { font-size: 14px; font-weight: 600; color: #202026; }
.items-fp .fp-card-icon + div > div:last-child { font-size: 25px; font-weight: 600; color: #202026; line-height: 30px; }
.items-fp h3 { font-size: 16px !important; font-weight: 600 !important; }
.items-fp h3 + p { font-size: 12px !important; margin-top: 4px !important; }
.items-fp input[type="text"] { height: 36px; border-radius: 7px; font-size: 12px; background: #fff; }
.items-fp div:has(> table) { overflow-x: auto; }
.items-fp table { min-width: 920px; }
.items-fp thead { background: #fff !important; font-size: 11px !important; }
.items-fp thead tr { height: 32px !important; }
.items-fp th { font-weight: 600; border-right: 0 !important; text-align: left !important; padding: 0 10px !important; }
.items-fp td { height: 48px !important; padding: 4px 10px !important; font-size: 11px; text-align: left; border-bottom: 1px solid #ECEEEF; }
.items-fp td .justify-center { justify-content: flex-start; }
.items-fp td .text-center { text-align: left; }
.items-fp .fp-type { font-size: 10px; font-weight: 600; line-height: 14px; padding: 2px 5px; border-radius: 4px; text-transform: capitalize; }
.items-fp .fp-type-make { color: #146f87; background: #e6f3f6; }
.items-fp .fp-type-buy { color: #292675; background: #ebeaf6; }
.items-fp .fp-type-sell { color: #7e2f95; background: #f5e9f8; }
.items-fp tr[class*="bg-[#FFF8F8]"] { background: #282A30 !important; box-shadow: none !important; }
.items-fp tr[class*="bg-[#FFF8F8]"] td, .items-fp tr[class*="bg-[#FFF8F8]"] td :not(.fp-type):not(img) { color: #fff !important; }
.items-fp tr[class*="bg-[#FFF8F8]"] td .fp-type { background: #fff; }
.items-fp tr[class*="bg-[#FFF8F8]"] td [class*="rounded-full"] { background-color: rgba(255,255,255,.14) !important; }
@media (max-width: 1279px) {
  .items-fp .fp-split > :nth-child(2) {
    position: fixed; top: 0; right: 0; bottom: 0; z-index: 450;
    width: min(520px, 100vw) !important; max-width: 100vw !important;
    overflow-y: auto; background: #fff; box-shadow: -10px 0 30px rgba(0,0,0,.2);
  }
}
@media (max-width: 639px) {
  .items-fp > div { padding-left: 10px; padding-right: 10px; }
  .items-fp .fp-card { padding: 8px; }
  .items-fp .fp-card-icon { width: 38px; height: 40px; }
  .items-fp .fp-card-icon + div > div:last-child { font-size: 20px; }
}
/* items-fp:end */
'@

foreach ($k in $files.Keys) {
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  Copy-Item -LiteralPath $files[$k] -Destination "$($files[$k]).fp.bak" -Force
  [IO.File]::WriteAllText($files[$k], $out, $utf8)
}
Write-Host 'Done: Items screen update ho gayi.' -ForegroundColor Green