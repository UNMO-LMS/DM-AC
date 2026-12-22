# change25 - BOM Items table: search, sorting aur naya table design (sirf frontend, koi backup nahi)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$path = Join-Path $root 'frontend\src\components\items\detail\ItemDetailBomTab.tsx'
if (-not (Test-Path $path)) { throw 'ItemDetailBomTab.tsx nahi mili. Script Code2 folder se chalayein.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$original = [IO.File]::ReadAllText($path, $utf8)
$text = $original.Replace("`r`n", "`n")
if ($text.Contains('bomSortHead')) { Write-Host 'skip: pehle se applied hai'; return }
$missing = @()
function Swap([string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($script:text.Contains($old)) { $script:text = $script:text.Replace($old, $new) } else { $script:missing += $old }
}

$old = @'
  const [editingId, setEditingId] = useState<number | null>(null);

'@
$new = @'
  const [editingId, setEditingId] = useState<number | null>(null);
  const [bomSearch, setBomSearch] = useState("");
  const [bomSort, setBomSort] = useState<{ key: "name" | "category" | "qty" | "uom"; asc: boolean } | null>(null);

'@
Swap $old $new

$old = @'
  const bomItemCount = displayRows.length;

'@
$new = @'
  const bomItemCount = displayRows.length;
  const bomSortValue = (row: any, key: "name" | "category" | "qty" | "uom"): string | number => {
    if (key === "name") return String(row.componentItem?.itemName || row.component_name || row.itemName || "");
    if (key === "category") return String(bomComponentCategoryLabel(row.componentItem) || "");
    if (key === "qty") return Number(row.totalDemand ?? row.totalQuantity ?? row.quantityPerUnit ?? row.quantity ?? row.qty ?? 0);
    return String(row.unitOfMeasure || row.unit_of_measure || row.unit || "");
  };
  const bomQuery = rawMaterialPickerV2 ? bomSearch.trim().toLowerCase() : "";
  const viewRows: any[] = (displayRows as any[]).filter((row: any) =>
    `${bomSortValue(row, "name")} ${row.componentItem?.itemSubtitle ?? ""} ${bomSortValue(row, "category")}`
      .toLowerCase()
      .includes(bomQuery)
  );
  // Exploded view is a tree, so its order is kept.
  if (bomSort && !isExplodedView) {
    viewRows.sort((a, b) => {
      const x = bomSortValue(a, bomSort.key);
      const y = bomSortValue(b, bomSort.key);
      const diff = typeof x === "number" ? x - Number(y) : x.localeCompare(String(y), undefined, { numeric: true });
      return bomSort.asc ? diff : -diff;
    });
  }
  const bomSortHead = (key: "name" | "category" | "qty" | "uom", label: string) => (
    <button
      type="button"
      disabled={isExplodedView}
      onClick={() => setBomSort((s) => ({ key, asc: s?.key === key ? !s.asc : true }))}
      className="font-medium enabled:hover:text-[#0F172A]"
    >
      {label}
      {bomSort?.key === key && !isExplodedView ? <span className="ml-1">{bomSort.asc ? "\u2191" : "\u2193"}</span> : null}
    </button>
  );

'@
Swap $old $new

$old = @'
{rawMaterialPickerV2 ? "Component" : null}
'@
$new = @'
{rawMaterialPickerV2 ? bomSortHead("name", "Component") : null}
'@
Swap $old $new

$old = @'
<div className="w-32 text-center shrink-0">Category</div>
'@
$new = @'
<div className="w-32 text-center shrink-0">{bomSortHead("category", "Category")}</div>
'@
Swap $old $new

$old = @'
{isExplodedView ? "Total QTY" : "QTY"}
'@
$new = @'
{bomSortHead("qty", isExplodedView ? "Total QTY" : "QTY")}
'@
Swap $old $new

$old = @'
                UOM
              </div>
'@
$new = @'
                {bomSortHead("uom", "UOM")}
              </div>
'@
Swap $old $new

$old = @'
{displayRows.length === 0 ? (
'@
$new = @'
{viewRows.length === 0 ? (
'@
Swap $old $new

$old = @'
                  No components in BOM.

'@
$new = @'
                  {bomQuery ? "No matching components." : "No components in BOM."}

'@
Swap $old $new

$old = @'
displayRows.map((row: any, index: number) => {
'@
$new = @'
viewRows.map((row: any, index: number) => {
'@
Swap $old $new

$old = @'
                iconSrc={bomItemsIcon}

'@
$new = @'
                iconSrc={bomItemsIcon}
                action={
                  <input
                    type="search"
                    aria-label="Search components"
                    placeholder="Search components..."
                    value={bomSearch}
                    onChange={(e) => setBomSearch(e.target.value)}
                    className="h-9 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-[13px] outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] sm:w-72"
                  />
                }

'@
Swap $old $new

$old = @'
bg-[#F8FAFC] text-[11px] font-medium text-[#64748B] border-b border-[#CBD5E1]
'@
$new = @'
h-12 bg-white text-[13px] font-medium text-[#64748B] border-b border-[#E2E8F0]
'@
Swap $old $new

$old = @'
"border-b border-[#E8E8E8] last:border-b-0 bg-white"
'@
$new = @'
"border-b border-[#E2E8F0] last:border-b-0 bg-white py-4 transition-colors hover:bg-[#F8FAFC]"
'@
Swap $old $new

$old = @'
w-full h-10 px-1.5 border border-[#CBD5E1] rounded-[6px] flex
'@
$new = @'
w-full h-10 px-1.5 flex
'@
Swap $old $new

$old = @'
muted ? "bg-[#F5F5F5] text-[#9CA3AF]" : "bg-[#F1F5F9] text-[#0F172A]"
'@
$new = @'
muted ? "text-[#9CA3AF]" : "text-[#0F172A]"
'@
Swap $old $new

$old = @'
text-xs font-semibold text-[#A00000] text-center leading-snug
'@
$new = @'
rounded-full border border-[#E2E8F0] px-2.5 py-0.5 text-center text-xs font-semibold leading-snug text-[#0F172A]
'@
Swap $old $new

if ($missing.Count -gt 0) { $missing | ForEach-Object { Write-Host ('nahi mila: ' + $_) -ForegroundColor Yellow }; throw 'Kuch hissay nahi mile, file change nahi hui. Pehle BOM wale purane patches chalayein.' }
if ($original.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($path, $text, $utf8)
Write-Host 'ok: ItemDetailBomTab.tsx'