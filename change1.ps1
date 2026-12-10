# change28.ps1 - Create Subcontract Item: Vendor dropdown ab Customer jaisa (search icon, clear X, multiline options),
# menu ke fonts 3px chhote (FRONTEND ONLY)
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change28.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) { $root = $PSScriptRoot }
$tsx = Join-Path $root "frontend\src\components\quotations\QuotationVendorFieldSelect.tsx"
$css = Join-Path $root "frontend\src\index.css"
foreach ($p in @($tsx, $css)) { if (-not (Test-Path $p)) { throw "File nahi mili: $p . Script Code2 folder se chalayen." } }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$t = [System.IO.File]::ReadAllText($tsx)
$c = [System.IO.File]::ReadAllText($css)
if ($t.Contains("q-vendor-menu")) { Write-Host "[skip] already applied" -ForegroundColor Yellow; exit 0 }

$clearJsx = @'
<Search className="q-vendor-search" strokeWidth={2} aria-hidden />
        {!disabled && (displayLabel || (typing && query)) ? (
          <button
            type="button"
            aria-label="Clear vendor"
            className="q-vendor-clear"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onChange(null, null);
              setQuery("");
              setTyping(true);
              setOpen(true);
            }}
          >
            <X size={12} strokeWidth={2} />
          </button>
        ) : null}
        <ChevronDown
'@
$clearJsx = $clearJsx.TrimEnd("`r", "`n")

$pairs = @(
  @('import { ChevronDown, Loader2, Check } from "lucide-react";', 'import { ChevronDown, Loader2, Check, Search, X } from "lucide-react";'),
  @('<ChevronDown', $clearJsx),
  @('"Select Vendor"', '"Search vendor"'),
  @('className="w-full q-field-input bg-transparent outline-none pr-6"', 'className="w-full q-field-input bg-transparent outline-none pl-5 pr-12"'),
  @('minPanelWidth={280}', 'minPanelWidth={280}' + "`n          " + 'className="q-vendor-menu"'),
  @('className={`q-anchored-menu__option ${', 'className={`q-anchored-menu__option q-anchored-menu__option--multiline ${')
)
foreach ($p in $pairs) {
  if (-not $t.Contains($p[0])) { throw "Pattern match nahi hua: $($p[0]) - kuch change nahi hua." }
  $t = $t.Replace($p[0], $p[1])
}

$cssAdd = @'


/* ===== change28: Vendor dropdown = Customer jaisa, menu fonts 3px chhote ===== */
.q-vendor-search {
  position: absolute;
  left: 14px;
  bottom: 12px;
  width: 12px;
  height: 12px;
  color: #94a3b8;
  pointer-events: none;
}

.q-vendor-clear {
  position: absolute;
  right: 30px;
  bottom: 8px;
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #a00000;
  cursor: pointer;
}

.q-vendor-clear:hover {
  background: rgba(160, 0, 0, 0.08);
}

/* menu: Customer menu se 3px chhota text (size badalna ho to sirf yeh 2 variables) */
.q-anchored-menu.q-vendor-menu {
  --q-vendor-title-size: calc(var(--q-menu-opt-font-size) - 3px);
  --q-vendor-sub-size: calc(var(--q-menu-opt-font-size) - 3px);
}

.q-vendor-menu .q-anchored-menu__option-title {
  font-size: var(--q-vendor-title-size);
  line-height: 12px;
}

.q-vendor-menu .q-anchored-menu__option-sub {
  font-size: var(--q-vendor-sub-size);
  line-height: 11px;
}

.q-vendor-menu .q-anchored-menu__option--multiline {
  min-height: 28px;
  padding-top: 5px;
  padding-bottom: 5px;
}
'@

[System.IO.File]::WriteAllText($tsx, $t, $utf8)
[System.IO.File]::WriteAllText($css, ($c.TrimEnd() + $cssAdd + "`n"), $utf8)
Write-Host "[ok] Vendor dropdown Customer jaisa ho gaya. Browser refresh karein." -ForegroundColor Green