# change8.ps1 - Items table: heading click se sorting (arrows) aur heading color #E6F0FA.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change8.ps1
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$src = Join-Path (Get-Location).Path 'frontend/src'
$pTable = Join-Path $src 'components/ui/DataTable.tsx'
$pCols  = Join-Path $src 'components/items/itemsV2CatalogColumns.tsx'
$pCss   = Join-Path $src 'index.css'
foreach ($p in $pTable, $pCols, $pCss) { if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $p (Code2 folder se chalayein)" } }

$t = [IO.File]::ReadAllText($pTable, $utf8).Replace("`r`n", "`n")
$c = [IO.File]::ReadAllText($pCols, $utf8).Replace("`r`n", "`n")
$css = [IO.File]::ReadAllText($pCss, $utf8)
if ($t.Contains('columnSort')) { Write-Host 'Pehle se apply hai.' -ForegroundColor Yellow; exit 0 }

function Swap([string]$text, [string]$old, [string]$new) {
    $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
    $i = $text.IndexOf($old)
    if ($i -lt 0) { throw "Code match nahi hua, kuch change nahi hua: $old" }
    return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

# ---------- Module 1: DataTable (sirf un columns par asar jin mein sortValue ho) ----------
$t = Swap $t 'ArrowUpDown } from "lucide-react";' 'ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";'
$t = Swap $t "export interface ColumnDef<T> {`n  header: string;" "export interface ColumnDef<T> {`n  header: string;`n  /** Ho to heading click par sorting hoti hai. */`n  sortValue?: (item: T) => string | number;"
$t = Swap $t '  const [currentPage, setCurrentPage] = useState(1);' @'
  const [currentPage, setCurrentPage] = useState(1);
  const [columnSort, setColumnSort] = useState<{ header: string; dir: "asc" | "desc" } | null>(null);
  // Click: ascending -> descending -> normal order
  const toggleColumnSort = (header: string) => {
    setColumnSort((prev) =>
      prev?.header !== header ? { header, dir: "asc" } : prev.dir === "asc" ? { header, dir: "desc" } : null
    );
    setCurrentPage(1);
  };
'@
$t = Swap $t '    if (onSortChange) onSortChange(val);' "    setColumnSort(null);`n    if (onSortChange) onSortChange(val);"
$t = Swap $t '  const currentItems = filteredData.slice(startIndex, endIndex);' @'
  const sortGetter = columns.find((col) => col.header === columnSort?.header)?.sortValue;
  const orderedData =
    columnSort && sortGetter
      ? [...filteredData].sort((a, b) => {
          const x = sortGetter(a);
          const y = sortGetter(b);
          if (x === "" || y === "") return x === y ? 0 : x === "" ? 1 : -1; // khali values aakhir mein
          const diff =
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
          return columnSort.dir === "asc" ? diff : -diff;
        })
      : filteredData;
  const currentItems = orderedData.slice(startIndex, endIndex);
'@
$t = Swap $t '                    {col.header}' @'
                    {col.sortValue ? (
                      <button type="button" className="th-sort" onClick={() => toggleColumnSort(col.header)}>
                        {col.header}
                        {columnSort?.header !== col.header ? (
                          <ArrowUpDown size={13} className="opacity-40" />
                        ) : columnSort.dir === "asc" ? (
                          <ArrowUp size={14} />
                        ) : (
                          <ArrowDown size={14} />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
'@

# ---------- Module 2: har column ki sort value ----------
$c = Swap $c 'header: "Item Name",' "header: `"Item Name`",`n      sortValue: (item) => itemDisplayName(item),"
$c = Swap $c 'header: "Revision",' "header: `"Revision`",`n      sortValue: (item) => item.revision || `"`","
$c = Swap $c 'header: "Type",' "header: `"Type`",`n      sortValue: (item) => String(item.item_type || `"`"),"
$c = Swap $c 'header: "Inventory",' "header: `"Inventory`",`n      sortValue: (item) => catalogItemOnHandTotal(item),"
$c = Swap $c 'header: "Expected Supply",' "header: `"Expected Supply`",`n      sortValue: (item) => expectedSupplyDelta(item),"
$c = Swap $c 'header: "Tags",' "header: `"Tags`",`n      sortValue: (item) => (item.tags || []).join(`", `"),"

# ---------- Module 3: heading color ----------
$add = @'

/* items-sort8:begin */
.items-fp .fp-list table thead,
.items-fp .fp-list table thead tr,
.items-fp .fp-list table thead th { background: #E6F0FA !important; }
.items-fp .fp-list table thead th .th-sort { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; padding: 0; font: inherit; color: inherit; cursor: pointer; }
.items-fp .fp-list table thead th .th-sort:hover { color: #1D5FA7; }
/* items-sort8:end */
'@

[IO.File]::WriteAllText($pTable, $t, $utf8)
[IO.File]::WriteAllText($pCols, $c, $utf8)
[IO.File]::WriteAllText($pCss, $css.TrimEnd() + "`n" + $add.Replace("`r`n", "`n") + "`n", $utf8)
Write-Host 'change8 apply ho gaya. Ctrl+Shift+R karein.' -ForegroundColor Green