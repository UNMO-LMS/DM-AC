# change1.ps1 - Items page: theme (laal) hover, selected row, buttons, attachment icon aur card amounts. Sirf frontend.
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change1.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$pCss = Join-Path (Get-Location).Path 'frontend/src/index.css'
if (-not (Test-Path -LiteralPath $pCss)) { throw "File nahi mili: $pCss (Code2 folder se chalayein)" }
$css = [IO.File]::ReadAllText($pCss, $utf8)
if (-not $css.Contains('/* items-table:begin */')) { throw 'index.css mein Items page ki styles nahi milin. Pehle latest code pull karein.' }

# ---------- Summary cards (TSX): sirf amount add karna ----------
$pCards  = Join-Path (Get-Location).Path 'frontend/src/components/items/ItemsSummaryCards.tsx'
$pLayout = Join-Path (Get-Location).Path 'frontend/src/components/items/ItemsCatalogLayoutV2.tsx'
$out = @{}
$pPanel  = Join-Path (Get-Location).Path 'frontend/src/components/items/ItemDetailPanelV2.tsx'
$pHeader = Join-Path (Get-Location).Path 'frontend/src/components/layout/Header.tsx'
foreach ($p in $pCards, $pLayout, $pHeader, $pPanel) {
    if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $p" }
    $out[$p] = [IO.File]::ReadAllText($p, $utf8)
}
function Edit([string]$path, [string]$old, [string]$new) {
    $text = $out[$path]
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $old = $old.Replace("`r`n", "`n").Replace("`n", $eol)
    $new = $new.Replace("`r`n", "`n").Replace("`n", $eol)
    if ($Undo) { if ($text.Contains($new)) { $out[$path] = $text.Replace($new, $old) }; return }
    if ($text.Contains($new)) { return }
    if (-not $text.Contains($old)) { throw "Code match nahi hua, kuch change nahi hua: $old" }
    $out[$path] = $text.Replace($old, $new)
}

Edit $pCards 'import type { ItemsSummary } from "../../types/item.types";' @'
import type { ItemsSummary } from "../../types/item.types";
import { formatMoney } from "../../lib/quotationMath";
'@
Edit $pCards @'
  useInventoryIcons?: boolean;
}
'@ @'
  useInventoryIcons?: boolean;
  showAmounts?: boolean;
}
'@
Edit $pCards @'
  useInventoryIcons = false,
}) => (
'@ @'
  useInventoryIcons = false,
  showAmounts = false,
}) => (
'@
Edit $pCards @'
{count}</div>
          </div>

'@ @'
{count}</div>
          </div>
          {showAmounts && "value" in data && (
            <div className="fp-card-amount">{formatMoney(Number(data.value) || 0)}</div>
          )}

'@
Edit $pLayout 'useInventoryIcons={isCatalogV2List}' @'
useInventoryIcons={isCatalogV2List}
            showAmounts={mode === "items-v2"}
'@

Edit $pHeader @'
  addLabel: "Item",
  addPath: "/items?create=1",
'@ @'
  addLabel: "Create Item",
  addPath: "/items?create=1",
'@

Edit $pPanel '>{src.status}</span>' '>{String(src.status || "").replace(/_/g, " ")}</span>'
Edit $pPanel '`${s.source} ${s.status}`' '`${s.source} ${s.status} ${String(s.status).replace(/_/g, " ")}`'

# ---------- Module 12: Boxed pagination (shadcn style) ----------
$pTable = Join-Path (Get-Location).Path 'frontend/src/components/ui/DataTable.tsx'
$pPager = Join-Path (Get-Location).Path 'frontend/src/components/ui/pagination.tsx'
$out[$pTable] = [IO.File]::ReadAllText($pTable, $utf8)
$pager = @'
// items-pagination (change1)
import * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import { cn } from "../../lib/utils";

export function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return <nav aria-label="pagination" className={cn("flex justify-center", className)} {...props} />;
}

export function PaginationContent({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("m-0 flex list-none flex-row flex-wrap items-center gap-0.5 rounded-lg border border-gray-200 bg-white p-1", className)} {...props} />;
}

export function PaginationItem(props: React.ComponentProps<"li">) {
  return <li {...props} />;
}

type PaginationLinkProps = React.ComponentProps<"a"> & { isActive?: boolean; disabled?: boolean };

export function PaginationLink({ className, isActive, disabled, onClick, ...props }: PaginationLinkProps) {
  return (
    <a
      href="#"
      aria-current={isActive ? "page" : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={(e) => {
        e.preventDefault();
        if (!disabled) onClick?.(e);
      }}
      className={cn(
        "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border border-transparent px-2.5 text-sm font-medium text-gray-700 no-underline transition-colors hover:bg-[#FFF1F2] hover:text-[#A00000]",
        isActive && "border-[#A00000] text-[#A00000]",
        disabled && "pointer-events-none opacity-40",
        className
      )}
      {...props}
    />
  );
}

type PageItem = { label: number | string; targetPage?: number; isEllipsis?: boolean };

export function BoxedPager({ page, total, items, onPage }: { page: number; total: number; items: PageItem[]; onPage: (p: number) => void }) {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationLink aria-label="Go to previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeftIcon className="size-4" />
            <span className="hidden sm:block">Previous</span>
          </PaginationLink>
        </PaginationItem>
        {items.map((it, i) => (
          <PaginationItem key={i}>
            <PaginationLink
              isActive={it.label === page}
              aria-label={it.isEllipsis ? `Jump to page ${it.targetPage}` : `Page ${it.label}`}
              onClick={() => it.targetPage && onPage(it.targetPage)}
            >
              {it.isEllipsis ? <MoreHorizontalIcon className="size-4" /> : it.label}
            </PaginationLink>
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationLink aria-label="Go to next page" disabled={page >= total} onClick={() => onPage(page + 1)}>
            <span className="hidden sm:block">Next</span>
            <ChevronRightIcon className="size-4" />
          </PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
'@
if ((Test-Path -LiteralPath $pPager) -and -not ([IO.File]::ReadAllText($pPager, $utf8)).Contains('items-pagination (change1)')) { throw "pagination.tsx pehle se hai, usko nahi chhera: $pPager" }

Edit $pTable @'
  getRowClassName?: (item: T) => string;
'@ @'
  getRowClassName?: (item: T) => string;
  boxedPagination?: boolean;
'@
Edit $pTable @'
  getRowClassName,

'@ @'
  getRowClassName,
  boxedPagination = false,

'@
Edit $pTable @'
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
'@ @'
        {boxedPagination ? (
          <BoxedPager page={currentPage} total={totalPages} items={getPageNumbers()} onPage={setCurrentPage} />
        ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
'@
Edit $pTable @'
            Next
          </button>
        </div>
'@ @'
            Next
          </button>
        </div>
        )}
'@
if ($Undo) { $out[$pTable] = [regex]::Replace($out[$pTable], 'import \{ BoxedPager \} from "\./pagination";\r?\n', '') }
elseif (-not $out[$pTable].Contains('import { BoxedPager }')) { $out[$pTable] = 'import { BoxedPager } from "./pagination";' + "`n" + $out[$pTable] }
Edit $pLayout 'activeRowId={selectedId}' 'activeRowId={selectedId} boxedPagination={mode === "items-v2"}'

# Purana block (agar ho) hata do, taake dobara chalane par duplicate na bane
$pattern = '(?s)(\r?\n)*/\* items-theme15:begin \*/.*?/\* items-theme15:end \*/(\r?\n)?'
$had = [regex]::IsMatch($css, $pattern)
$css = [regex]::Replace($css, $pattern, "`n")

if ($Undo) { if (Test-Path -LiteralPath $pPager) { Remove-Item -LiteralPath $pPager } } else { [IO.File]::WriteAllText($pPager, $pager, $utf8) }
foreach ($p in $pCards, $pLayout, $pHeader, $pPanel, $pTable) { [IO.File]::WriteAllText($p, $out[$p], $utf8) }

if ($Undo) {
    if (-not $had) { Write-Host 'Change apply hi nahi tha.' -ForegroundColor Yellow; exit 0 }
    [IO.File]::WriteAllText($pCss, $css, $utf8)
    Write-Host 'Change1 wapas le liya gaya.' -ForegroundColor Green
    exit 0
}

$add = @'

/* items-theme15:begin */

/* Module 1: Row hover (main table aur panel table) */
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):hover,
.items-fp [data-panel="fp-panel"] tbody tr:hover { background: #fff1f2 !important; }
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):hover > td:first-child,
.items-fp [data-panel="fp-panel"] tbody tr:hover > td:first-child { box-shadow: inset 3px 0 0 #a00000; }
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):hover > td:first-child .font-semibold { color: #a00000 !important; }
.items-fp .fp-list tbody tr:not([class*="bg-[#FFF8F8]"]):active { background: #ffe4e6 !important; }

/* Module 2: Selected row (kaale ki jagah laal) */
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] { background: #a00000 !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"]:hover { background: #8f0000 !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] > td { border-bottom-color: #a00000; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td:first-child [class*="text-[11px]"] { color: #ffd9dc !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td:last-child svg { color: #fff !important; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td span.fp-type { background: #fff; }

/* Module 3: Black buttons -> theme */
a[data-items="add"] { background: #a00000 !important; }
a[data-items="add"]:hover { background: #8a0000 !important; box-shadow: 0 4px 12px rgba(160,0,0,.28) !important; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a { background: #a00000; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a:hover { background: #8a0000; box-shadow: 0 4px 12px rgba(160,0,0,.28); }

/* Module 4: Toolbar, menu aur sorting hover */
.items-refresh:hover { background: #fff1f2; border-color: #a00000; color: #a00000; }
.items-fp .order-2 button:hover { background: #fff1f2 !important; border-color: #a00000 !important; color: #a00000 !important; }
.items-fp .fp-list td:last-child button:hover { background: #ffe4e6; }
.items-fp .fp-list tbody tr[class*="bg-[#FFF8F8]"] td:last-child button:hover { background: rgba(255,255,255,.18); }
.items-fp .fp-list table thead th .th-sort:hover,
.items-fp [data-panel="fp-panel"] thead th .th-sort:hover { color: #a00000; }

/* Module 5: Right panel */
.items-fp [data-panel="fp-panel"] .fp-invlist > div:hover { background: #fff1f2; box-shadow: inset 3px 0 0 #a00000; }
.items-fp [data-panel="fp-panel"] [role="tab"]:hover { color: #a00000 !important; }
.items-fp [data-panel="fp-panel"] [role="tab"][aria-selected="true"] { border-bottom-color: #a00000; }
.items-fp :is(input, button):focus-visible { outline-color: #a00000; }
/* Module 6: Images column ki heading mein attachment (paperclip) icon */
.items-fp .fp-list table thead th:first-child::after { content: ""; float: right; width: 64px; height: 16px; margin-top: 2px; background: #5F6670; -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'/%3E%3C/svg%3E") center / 16px 16px no-repeat; }
/* Module 7: Make/Buy/Sell card mein amount (card design wahi) */
.items-fp .fp-card-amount { align-self: flex-end; flex-shrink: 0; font-size: 13px; font-weight: 400; line-height: 18px; color: #242424; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* Module 8: Create Item button, Create Quotation button jaisa */
a[data-items="add"] { height: 38px !important; padding: 0 22px !important; gap: 6px; border-radius: 6px !important; background: #a00000 !important; box-shadow: none !important; font-family: Inter, sans-serif; font-size: 13px !important; font-weight: 600 !important; }
a[data-items="add"]:hover, a[data-items="add"]:focus-visible { background: #8b0000 !important; box-shadow: none !important; }
a[data-items="add"]:active { translate: 0 1px; }
a[data-items="add"]::before { content: ""; width: 14px; height: 14px; margin: 0; background: currentColor; -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='M5 12h14M12 5v14'/%3E%3C/svg%3E") center / contain no-repeat; }
/* Module 9: Refresh Data button ka size aur alignment Create Item jaisa (rang wahi) */
.items-refresh { box-sizing: border-box; align-self: center; justify-content: center; height: 38px; padding: 0 22px; margin-right: -6px; gap: 6px; border-radius: 6px; font-family: Inter, sans-serif; font-size: 13px; font-weight: 600; line-height: 1.2; }
/* Module 10: Panel ki Source/GRN table responsive */
.items-fp [data-panel="fp-panel"] > * { min-width: 0; }
.items-fp [data-panel="fp-panel"] > :nth-child(3) { overflow-x: hidden; }
.items-fp [data-panel="fp-panel"] div:has(> table) { max-width: 100%; overflow: auto; }
.items-fp [data-panel="fp-panel"] div:has(> table) table { table-layout: auto !important; width: 100%; border-collapse: separate; border-spacing: 0; }
.items-fp [data-panel="fp-panel"] div:has(> table) thead th { top: 0; z-index: 2; }
.items-fp [data-panel="fp-panel"] div:has(> table) th:nth-child(n) { width: auto !important; white-space: nowrap; padding: 0 8px !important; }
.items-fp [data-panel="fp-panel"] div:has(> table) td { white-space: nowrap; }
.items-fp [data-panel="fp-panel"] div:has(> table) table:has(th:nth-child(5)) { min-width: 480px !important; }
.items-fp [data-panel="fp-panel"] div:has(> table) .fp-st { display: inline-flex; align-items: center; gap: 5px; max-width: none; white-space: nowrap; text-transform: capitalize; }
.items-fp [data-panel="fp-panel"] .fp-viewbtn a { width: 100%; max-width: 100%; }
/* Module 11: Panel khulne par list ke neeche khaali jagah nahi */
@media (min-width: 768px) {
  .items-fp .fp-split > [data-panel="fp-panel"] { contain: size; min-height: 640px; height: auto !important; align-self: stretch; }
  .items-fp .fp-split > [data-panel="fp-panel"] > :nth-child(3) { min-height: 0; overflow-y: auto; }
}
/* items-theme15:end */
'@

$nl = if ($css.Contains("`r`n")) { "`r`n" } else { "`n" }
$add = $add.Replace("`r`n", "`n").Replace("`n", $nl)
[IO.File]::WriteAllText($pCss, $css.TrimEnd() + $nl + $add + $nl, $utf8)
Write-Host 'Change1 apply ho gaya (frontend).' -ForegroundColor Green