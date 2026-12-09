# change2.ps1 - Add Manual Item: Item Name dropdown opens on click (no typing needed),
#                same look/animation as Details > Customer search, animated ImageIcon when no image.
# Run from repo root (Code2 - the folder that has backend and frontend):
#     .\change2.ps1            -> applies changes
#     .\change2.ps1 -WhatIf    -> only shows what would change
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "backend")) -or -not (Test-Path (Join-Path $root "frontend"))) {
    throw "Run this from the repo root (Code2) - backend and frontend folders not found in $root"
}
$utf8 = New-Object System.Text.UTF8Encoding $false

function Edit-File([string]$rel, [string]$old, [string]$new) {
    $path = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
    $text = [System.IO.File]::ReadAllText($path)
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $o = ($old -replace "`r`n", "`n").Replace("`n", $eol)
    $n = ($new -replace "`r`n", "`n").Replace("`n", $eol)
    if ($text.Contains($n) -and -not $text.Contains($o)) { Write-Host "already applied  $rel" -ForegroundColor DarkGray; return }
    $idx = $text.IndexOf($o)
    if ($idx -lt 0) { throw "Anchor not found in $rel (file changed?). First 70 chars: $($o.Substring(0, [Math]::Min(70, $o.Length)))" }
    if ($text.IndexOf($o, $idx + 1) -ge 0) { throw "Anchor not unique in $rel" }
    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow; return }
    [System.IO.File]::WriteAllText($path, $text.Remove($idx, $o.Length).Insert($idx, $n), $utf8)
    Write-Host "edited   $rel" -ForegroundColor Green
}

function New-File([string]$rel, [string]$content) {
    $path = Join-Path $root $rel
    if ($WhatIf) { Write-Host "[dry-run] would write $rel" -ForegroundColor Yellow; return }
    $dir = Split-Path $path -Parent
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    [System.IO.File]::WriteAllText($path, $content, $utf8)
    Write-Host "wrote    $rel" -ForegroundColor Green
}

Write-Host "== Step 1: Backend - items/search supports browse=true ==" -ForegroundColor Cyan
Edit-File 'backend/src/controllers/itemController.ts' @'
export const searchQuotableItems = async (req: Request, res: Response) => {
  try {
    const searchTerm = String(req.query.q ?? req.query.search ?? "").trim();
    if (!searchTerm) {
      return res.json({ ok: true, items: [] });
    }

'@ @'
export const searchQuotableItems = async (req: Request, res: Response) => {
  try {
    const searchTerm = String(req.query.q ?? req.query.search ?? "").trim();
    // browse=true: empty query returns the first items (click-to-open dropdown).
    const browse = req.query.browse === "true";
    if (!searchTerm && !browse) {
      return res.json({ ok: true, items: [] });
    }

'@

Edit-File 'backend/src/controllers/itemController.ts' @'
.take(forPurchaseOrder ? 150 : 50)
'@ @'
.take(forPurchaseOrder ? 150 : browse && !searchTerm ? 30 : 50)
'@

Write-Host "== Step 2: API - searchItems browse option ==" -ForegroundColor Cyan
Edit-File 'frontend/src/api/quotationService.ts' @'
filters?: { inventoryCategory?: string; materialForm?: string }
  ): Promise<CatalogItem[]> => {
'@ @'
filters?: { inventoryCategory?: string; materialForm?: string; browse?: boolean }
  ): Promise<CatalogItem[]> => {
'@

Edit-File 'frontend/src/api/quotationService.ts' @'
    if (filters?.materialForm?.trim()) {
'@ @'
    if (filters?.browse) {
      url += `&browse=true`;
    }
    if (filters?.materialForm?.trim()) {
'@

Write-Host "== Step 3: Animated ImageIcon + result row fallback ==" -ForegroundColor Cyan
New-File 'frontend/src/components/ui/ImageIcon.tsx' @'
import type { SVGProps } from "react";

/**
 * Animated "no image" placeholder (draws frame -> mountain line -> sun).
 * Used where an item has no photo or the photo fails to load.
 */
export function ImageIcon({ size = 24, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...props}
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path strokeDasharray="66" strokeDashoffset="66" strokeWidth="2" d="M3 14v-9h18v14h-18v-5">
          <animate fill="freeze" attributeName="stroke-dashoffset" dur="0.6s" values="66;0" />
        </path>
        <path strokeDasharray="26" strokeDashoffset="26" strokeWidth="2" d="M3 16l4 -3l3 2l6 -5l5 4">
          <animate fill="freeze" attributeName="stroke-dashoffset" begin="0.6s" dur="0.4s" to="0" />
        </path>
      </g>
      <circle cx="7.5" cy="9.5" r="1.5" fill="currentColor" opacity="0">
        <animate fill="freeze" attributeName="opacity" begin="1s" dur="0.2s" to="1" />
      </circle>
    </svg>
  );
}
'@

Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
import { Package } from "lucide-react";
'@ @'
import { ImageIcon } from "../ui/ImageIcon";
'@

Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
  const [loadingCost, setLoadingCost] = useState(
    resolveLiveCost && cached == null
  );

'@ @'
  const [loadingCost, setLoadingCost] = useState(
    resolveLiveCost && cached == null
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [thumb]);

'@

Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
        {thumb ? (
          <img src={thumb} alt="" className="q-catalog-search-option__thumb-img" />
        ) : (
          <Package className="q-catalog-search-option__thumb-fallback" strokeWidth={1.5} />
        )}
'@ @'
        {thumb && !imgFailed ? (
          <img
            src={thumb}
            alt=""
            className="q-catalog-search-option__thumb-img"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <ImageIcon size={16} className="q-catalog-search-option__thumb-fallback" />
        )}
'@

Write-Host "== Step 4: Add Manual Item - dropdown opens on click ==" -ForegroundColor Cyan
Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
    if (!query.trim()) {
      setCatalogSearchResults([]);
      setShowCatalogDropdown(false);
      if (catalogCommittedRef.current != null || selectedCatalogId != null) {
        clearCatalogDerivedFields();
      }
      setItemNumber("");
      return;
    }

    setSearchingCatalog(true);
    setShowCatalogDropdown(true);
    try {
      const results = await quotationService.searchItems(query.trim(), true, false);
      setCatalogSearchResults(results || []);
    } catch {
      setCatalogSearchResults([]);
    } finally {
      setSearchingCatalog(false);
    }
  };

'@ @'
    if (!query.trim()) {
      if (catalogCommittedRef.current != null || selectedCatalogId != null) {
        clearCatalogDerivedFields();
      }
      setItemNumber("");
      void loadCatalogResults("");
      return;
    }

    void loadCatalogResults(query);
  };

  /** Loads dropdown rows. Empty query = first items (browse), so the list shows on click. */
  const catalogSearchSeq = useRef(0);
  const catalogOpenAtRef = useRef(0);
  const loadCatalogResults = async (query: string) => {
    const seq = ++catalogSearchSeq.current;
    const q = query.trim();
    setSearchingCatalog(true);
    setShowCatalogDropdown(true);
    try {
      const results = await quotationService.searchItems(
        q,
        true,
        false,
        q ? undefined : { browse: true }
      );
      if (seq !== catalogSearchSeq.current) return;
      setCatalogSearchResults(results || []);
    } catch {
      if (seq === catalogSearchSeq.current) setCatalogSearchResults([]);
    } finally {
      if (seq === catalogSearchSeq.current) setSearchingCatalog(false);
    }
  };

  /** Open dropdown on click/focus (like Details > Customer). Guard avoids focus+click double load. */
  const openCatalogDropdown = () => {
    if (!usesListPickLayout || isTemporaryMode) return;
    const now = Date.now();
    if (now - catalogOpenAtRef.current < 300) return;
    catalogOpenAtRef.current = now;
    void loadCatalogResults(itemNumber);
  };

'@

Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
            onFocus={() => {
              if (usesListPickLayout && itemNumber.trim()) setShowCatalogDropdown(true);
            }}
'@ @'
            onFocus={openCatalogDropdown}
            onClick={openCatalogDropdown}
'@

Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
maxHeight={156}
'@ @'
maxHeight={224}
'@

Edit-File 'frontend/src/components/quotations/CreateManualItemCard.tsx' @'
                  : isSubconMode
                    ? "No matching items found. Select a catalog item to subcontract."
                    : "No matching items found. (You can type freely to create a new item)"}
'@ @'
                  : isSubconMode
                    ? "No matching items found. Select a catalog item to subcontract."
                    : itemNumber.trim()
                      ? "No matching items found. (You can type freely to create a new item)"
                      : "No items found."}
'@

Write-Host "== Step 5: Dropdown look like Customer search (CSS) ==" -ForegroundColor Cyan
$cssPath = Join-Path $root "frontend\src\index.css"
$cssMarker = '/* change2: catalog search dropdown matches Details > Customer search */'
$cssText = [System.IO.File]::ReadAllText($cssPath)
if ($cssText.Contains($cssMarker)) { Write-Host "already applied  frontend\src\index.css" -ForegroundColor DarkGray }
elseif ($WhatIf) { Write-Host "[dry-run] would append css to frontend\src\index.css" -ForegroundColor Yellow }
else {
    $cssNew = @'
/* change2: catalog search dropdown matches Details > Customer search */
.q-anchored-menu.q-catalog-search-menu {
  --q-menu-radius: 10px;
  --q-menu-max-h: 224px;
  border-radius: 10px;
}

.q-catalog-search-menu .q-anchored-menu__scroll {
  max-height: 224px;
}

.q-catalog-search-option {
  min-height: 44px;
  padding: 6px 12px;
  border-radius: 8px;
  gap: 10px;
}

.q-catalog-search-option__thumb {
  width: 32px;
  height: 32px;
  border-radius: 8px;
}

.q-catalog-search-option__thumb-fallback {
  width: 16px;
  height: 16px;
  color: #94a3b8;
}

.q-catalog-search-menu .q-catalog-search-option__name {
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  color: #323232;
}

.q-catalog-search-menu .q-catalog-search-option__sub {
  font-size: 10px;
  font-weight: 400;
  line-height: 14px;
  color: #94a3b8;
}

.q-catalog-search-menu .q-catalog-search-option__tag {
  font-size: 8px;
}

.q-catalog-search-menu .q-catalog-search-option__amount {
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  color: #323232;
}

.q-catalog-search-menu .q-catalog-search-option__per {
  font-size: 9px;
  line-height: 14px;
  color: #94a3b8;
}
'@
    $eol = if ($cssText.Contains("`r`n")) { "`r`n" } else { "`n" }
    $add = $eol + ($cssNew -replace "`r`n", "`n").Replace("`n", $eol) + $eol
    [System.IO.File]::WriteAllText($cssPath, $cssText.TrimEnd() + $eol + $add, $utf8)
    Write-Host "edited   frontend\src\index.css" -ForegroundColor Green
}

Write-Host ""
if ($WhatIf) { Write-Host "Dry run done." -ForegroundColor Yellow }
else { Write-Host "Done. Restart backend + frontend (npm run dev) and test Add Manual Item." -ForegroundColor Green }