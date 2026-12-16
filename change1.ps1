# change57.ps1 - Summary line switching aur tez (pehle change56 chalna chahiye)
# Sirf frontend. Run (Code2 folder se):  .\change57.ps1   (dobara run karna safe)
# Backup: .change-backups\change57\

param([switch]$NoBackup)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$src  = Join-Path $root 'frontend\src'
if (-not (Test-Path $src)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

function Norm([string]$s) { return $s.Replace("`r`n", "`n").TrimEnd("`n") }

function Save-File([string]$Path, [string]$Text, [bool]$Crlf) {
  if (-not $NoBackup -and (Test-Path $Path)) {
    $dir = Join-Path $root '.change-backups\change57'
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $bak = Join-Path $dir ([System.IO.Path]::GetFileName($Path))
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $Path -Destination $bak }
  }
  if ($Crlf) { $Text = $Text.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($Path, $Text, $utf8)
}

function Replace-Once([string]$Text, [string]$Old, [string]$New) {
  $o = Norm $Old
  $i = $Text.IndexOf($o, [System.StringComparison]::Ordinal)
  if ($i -lt 0 -or $Text.IndexOf($o, $i + $o.Length, [System.StringComparison]::Ordinal) -ge 0) {
    throw "Code match nahi hua (file badli hui hai). Is module ma kuch nahi likha."
  }
  return $Text.Substring(0, $i) + (Norm $New) + $Text.Substring($i + $o.Length)
}

# ---------------- MODULE 1 - SalesOrderItemTimelinePanel.tsx (dates pehle se load) ----------------
Write-Host "`nMODULE 1 - SalesOrderItemTimelinePanel.tsx (dates pehle se load)"
$path = Join-Path $src 'components\salesOrders\SalesOrderItemTimelinePanel.tsx'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change57')) { Write-Host "  [skip] already applied" }
else {
  $old = @'
const timelineCache = new Map<string, ItemTimeline>();
'@
  $new = @'
const timelineCache = new Map<string, ItemTimeline>();

/* change57: page khulte hi har line ki dates le lo */
export async function prefetchItemTimeline(orderId: number, itemId: number): Promise<void> {
  const key = `${orderId}:${itemId}`;
  if (timelineCache.has(key)) return;
  try {
    const data = await salesOrderService.getItemTimeline(orderId, itemId);
    if (timelineCache.has(key)) return;
    timelineCache.set(
      key,
      fillMissingCascadeFromDelivery(
        withDefaultOrderedDate({
          ordered_date: toInputDate(data.ordered_date) || "",
          production_due_date: toInputDate(data.production_due_date),
          ship_by_date: toInputDate(data.ship_by_date),
          delivery_due_date: toInputDate(data.delivery_due_date),
          estimated_low_priority_date: toInputDate(data.estimated_low_priority_date),
          estimated_moderate_priority_date: toInputDate(data.estimated_moderate_priority_date),
        })
      )
    );
  } catch {
    /* click par dobara try hoga */
  }
}
'@
  $t = Replace-Once $t $old $new
  Save-File $path $t $crlf
  Write-Host "  [saved] SalesOrderItemTimelinePanel.tsx"
}

# ---------------- MODULE 2 - SalesOrderForm.tsx (prefetch chalao) ----------------
Write-Host "`nMODULE 2 - SalesOrderForm.tsx (prefetch chalao)"
$path = Join-Path $src 'pages\salesOrders\SalesOrderForm.tsx'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change57')) { Write-Host "  [skip] already applied" }
else {
  $old = @'
import { SalesOrderItemAssociatedRecordsCard } from "../../components/salesOrders/SalesOrderItemAssociatedRecordsCard";
'@
  $new = @'
import { SalesOrderItemAssociatedRecordsCard } from "../../components/salesOrders/SalesOrderItemAssociatedRecordsCard";
import { prefetchItemTimeline } from "../../components/salesOrders/SalesOrderItemTimelinePanel"; /* change57 */
'@
  $t = Replace-Once $t $old $new
  $old = @'
  const selectedLineIndexRef = useRef<number | null>(selectedLineIndex);
'@
  $new = @'
  /* change57 */
  const soLineIdsKey = soItems.map((s) => s.id).filter(Boolean).join(",");
  useEffect(() => {
    if (!isEdit || !id) return;
    soLineIdsKey
      .split(",")
      .filter(Boolean)
      .slice(0, 30)
      .forEach((lineId) => void prefetchItemTimeline(Number(id), Number(lineId)));
  }, [isEdit, id, soLineIdsKey]);

  const selectedLineIndexRef = useRef<number | null>(selectedLineIndex);
'@
  $t = Replace-Once $t $old $new
  Save-File $path $t $crlf
  Write-Host "  [saved] SalesOrderForm.tsx"
}

# ---------------- MODULE 3 - QuotationCatalogItemInspector.tsx (stock cache) ----------------
Write-Host "`nMODULE 3 - QuotationCatalogItemInspector.tsx (stock cache)"
$path = Join-Path $src 'components\quotations\QuotationCatalogItemInspector.tsx'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change57')) { Write-Host "  [skip] already applied" }
else {
  $old = @'
export const QuotationCatalogItemInspector: React.FC<Props> = ({
'@
  $new = @'
/* change57: stock numbers yaad rakho */
const inventoryCache = new Map<string, { onHand: number; reserved: number; available: number }>();

export const QuotationCatalogItemInspector: React.FC<Props> = ({
'@
  $t = Replace-Once $t $old $new
  $old = @'
    let cancelled = false;
    setInventoryLive((prev) => ({ ...prev, loading: true }));
'@
  $new = @'
    let cancelled = false;
    const invKey = `${item.itemId}:${qty}`;
    const hit = inventoryCache.get(invKey);
    setInventoryLive(
      hit ? { ...hit, loading: false } : { onHand: null, reserved: null, available: null, loading: true }
    );
'@
  $t = Replace-Once $t $old $new
  $old = @'
        setInventoryLive({ onHand, reserved, available, loading: false });
'@
  $new = @'
        inventoryCache.set(invKey, { onHand, reserved, available });
        setInventoryLive({ onHand, reserved, available, loading: false });
'@
  $t = Replace-Once $t $old $new
  Save-File $path $t $crlf
  Write-Host "  [saved] QuotationCatalogItemInspector.tsx"
}

# ---------------- MODULE 4 - index.css ----------------
Write-Host "`nMODULE 4 - index.css"
$path = Join-Path $src 'index.css'
$raw = [System.IO.File]::ReadAllText($path, $utf8)
$crlf = $raw.Contains("`r`n")
$t = $raw.Replace("`r`n", "`n")
if ($t.Contains('change57:')) { Write-Host "  [skip] already applied" }
else {
  $css = @'
/* change57: summary line select hote hi rang foran badle (fade nahi) */
#sales-order-form .q-summary-table tbody tr,
#sales-order-form .q-summary-table tbody tr * {
  transition: none !important;
}
'@
  Save-File $path ($t.TrimEnd("`n") + "`n`n" + (Norm $css) + "`n") $crlf
  Write-Host "  [saved] index.css"
}

Write-Host "`nchange57 done. Ab: npm run build --workspace=frontend , phir browser ma Ctrl+Shift+R."