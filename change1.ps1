# =====================================================================
# change2.ps1  -  Add Manual Item  (FRONTEND ONLY)  - run AFTER change1.ps1
#   1. Header "Add Manual Item" ke saath wala icon remove
#   2. Item Name ka search icon remove
#   3. Item Name select hone ke baad cross (X) - Customer dropdown jaisa
#   4. Lead Time select hone ke baad cross (X)
#   5. Sab inputs ki alignment same (label + value ka margin / size ek jaisa)
# Run from:  ...\ampracore\Code2   ->   .\change2.ps1
# =====================================================================
$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src nahi mila. Script ko Code2 folder se chalayen." }
}
$q = Join-Path $root "frontend\src\components\quotations"
$files = @{
  Card  = Join-Path $q "CreateManualItemCard.tsx"
  Field = Join-Path $q "design\CatalogItemSearchField.tsx"
  Css   = Join-Path $q "design\catalog-item-field.css"
}
foreach ($f in $files.Values) { if (-not (Test-Path $f)) { throw "File missing: $f" } }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$bk = Join-Path $root "_backup_change2\$stamp"
New-Item -ItemType Directory -Force -Path $bk | Out-Null
foreach ($f in $files.Values) { Copy-Item $f -Destination $bk -Force }
Write-Host "[backup] $bk" -ForegroundColor DarkGray

$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf([string]$p) { return ([IO.File]::ReadAllText($p)) -replace "`r`n", "`n" }
function Write-Lf([string]$p, [string]$t) { [IO.File]::WriteAllText($p, $t, $utf8) }
function Rep([string]$text, [string]$old, [string]$new, [string]$what) {
  $old = $old -replace "`r`n", "`n"; $new = $new -replace "`r`n", "`n"
  if ($new -ne "" -and $text.Contains($new) -and -not $text.Contains($old)) { Write-Host "  [skip] $what (already applied)" -ForegroundColor Yellow; return $text }
  if (-not $text.Contains($old)) {
    if ($new -eq "") { Write-Host "  [skip] $what (already applied)" -ForegroundColor Yellow; return $text }
    throw "Pattern nahi mila: $what  (pehle change1.ps1 chalaya?)"
  }
  Write-Host "  [ok]   $what" -ForegroundColor Green
  return $text.Replace($old, $new)
}

# =====================================================================
# MODULE 1 : design\CatalogItemSearchField.tsx  (no search icon, clear X)
# =====================================================================
Write-Host "`n[1/3] design\CatalogItemSearchField.tsx" -ForegroundColor Cyan
$t = Read-Lf $files.Field

$t = Rep $t @'
import { Search } from "lucide-react";
'@ '' "remove Search import"

$t = Rep $t @'
  emptyHint?: string;
  onSelect: (item: CatalogItem) => void;
};
'@ @'
  emptyHint?: string;
  onSelect: (item: CatalogItem) => void;
  /** change2: cross (X) after select, same as Details > Customer. */
  onClear?: () => void;
};
'@ "prop: onClear"

$t = Rep $t @'
  emptyHint,
  onSelect,
}) => {
'@ @'
  emptyHint,
  onSelect,
  onClear,
}) => {
'@ "destructure onClear"

$t = Rep $t @'
        prefix={currentKey ? undefined : <Search size={15} strokeWidth={1.75} aria-hidden />}
'@ @'
        onClear={disabled || !onClear ? undefined : onClear}
'@ "search icon -> clear X"

Write-Lf $files.Field $t

# =====================================================================
# MODULE 2 : CreateManualItemCard.tsx  (no header icon, clear handlers)
# =====================================================================
Write-Host "`n[2/3] CreateManualItemCard.tsx" -ForegroundColor Cyan
$t = Read-Lf $files.Card

$t = Rep $t @'
          <span className="q-cat-icon" aria-hidden>
            {isCatalog ? (
              <LayoutList size={16} strokeWidth={2} />
            ) : mode === "subcontract" ? (
              <Handshake size={16} strokeWidth={2} />
            ) : mode === "temporary" ? (
              <Clock size={16} strokeWidth={2} />
            ) : (
              <NotebookPen size={16} strokeWidth={2} />
            )}
          </span>
'@ '' "remove header icon"

$t = Rep $t 'import { X, Loader2, Search, AlertTriangle, CheckCircle2, LayoutList, NotebookPen, Handshake, Clock } from "lucide-react";' 'import { X, Loader2, Search, AlertTriangle, CheckCircle2 } from "lucide-react";' "clean unused icon imports"

$t = Rep $t @'
            onSelect={handleSelectCatalogItem}
          />
        ) : (
'@ @'
            onSelect={handleSelectCatalogItem}
            onClear={() => {
              setItemNumber("");
              clearCatalogDerivedFields();
            }}
          />
        ) : (
'@ "Item Name: clear X"

$t = Rep $t @'
                value={leadTime}
                options={LEAD_TIME_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                onChange={setLeadTime}
              />
'@ @'
                value={leadTime}
                options={LEAD_TIME_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                onChange={setLeadTime}
                clearable
              />
'@ "Lead Time: clear X"

Write-Lf $files.Card $t

# =====================================================================
# MODULE 3 : design\catalog-item-field.css  (uniform alignment)
# =====================================================================
Write-Host "`n[3/3] design\catalog-item-field.css" -ForegroundColor Cyan
$c = Read-Lf $files.Css
if ($c.Contains("==== change2:")) { Write-Host "  [skip] css already applied" -ForegroundColor Yellow }
else {
  $c += @'

/* ==== change2: no header icon, uniform field alignment (label + value same offsets everywhere) ==== */
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-cat-header .q-cat-icon {
  display: none !important;
}

/* plain boxed inputs (Unit Price, Markup, Qty, Origin, UOM, Item Type, Material ETA ...) */
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) {
  height: var(--c28-field-h, 50px) !important;
  min-height: var(--c28-field-h, 50px) !important;
  padding: 0 14px 6px 14px !important;
  justify-content: flex-end !important;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) .q-field-label {
  top: 8px !important;
  left: 14px !important;
  font-size: var(--c28-label, 11px) !important;
  line-height: 13px !important;
  font-weight: 500 !important;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) .q-field-input,
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) .q-field-currency,
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) input {
  margin: 0 !important;
  padding: 0 !important;
  font-size: var(--c28-value, 14px) !important;
  line-height: 22px !important;
  font-weight: 500 !important;
  text-indent: 0 !important;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-field-box .flex.items-center.gap-1 {
  gap: 4px !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* dropdown fields (Item Name, Lead Time ...) - same label + value offsets as boxed inputs */
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f {
  position: relative;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f .q-f__label {
  top: 9px !important;
  left: 15px !important;
  margin: 0 !important;
  padding: 0 !important;
  font-size: var(--c28-label, 11px) !important;
  line-height: 13px !important;
  font-weight: 500 !important;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f .q-as-trigger {
  height: var(--c28-field-h, 50px) !important;
  min-height: var(--c28-field-h, 50px) !important;
  padding: 0 12px 6px 14px !important;
  align-items: flex-end !important;
  font-size: var(--c28-value, 14px) !important;
  line-height: 22px !important;
  font-weight: 500 !important;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f .q-as-value,
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f .q-as-search {
  margin: 0 !important;
  padding: 0 !important;
  font-size: var(--c28-value, 14px) !important;
  line-height: 22px !important;
  font-weight: 500 !important;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f .q-as-suffix {
  align-self: center;
  margin-top: 12px;
}
#quotation-form#quotation-form#quotation-form#quotation-form#quotation-form .q-catalog-item-card .q-f .q-as-prefix {
  display: none !important;
}
'@
  Write-Lf $files.Css $c
  Write-Host "  [ok]   css appended" -ForegroundColor Green
}

Write-Host "`nchange2 applied. Frontend dev server restart karein." -ForegroundColor Cyan
Write-Host "Rollback: $bk se files wapas copy karein." -ForegroundColor DarkGray