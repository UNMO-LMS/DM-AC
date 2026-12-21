# change6.ps1 - Staging ka latest code Code2 me laata hai, change2-4 (PO button + card) dobara lagata hai
# Code2 folder se chalayen:  .\change6.ps1
$ErrorActionPreference = 'Stop'
$code2   = (Get-Location).Path
$staging = Join-Path (Split-Path $code2 -Parent) 'MRP\Staging'
$utf8    = New-Object System.Text.UTF8Encoding($false)

$files = @(
  'backend\src\controllers\machineChat.controller.ts'
  'backend\src\controllers\purchaseOrder.controller.ts'
  'backend\src\controllers\quotationController.ts'
  'backend\src\controllers\salesOrderController.ts'
  'backend\src\routes\machineChat.routes.ts'
  'backend\src\services\taskTimerService.ts'
  'backend\src\services\transferQuotationItemsToSalesOrder.ts'
  'frontend\src\api\machineChatService.ts'
  'frontend\src\components\chat\JobChatPanel.tsx'
  'frontend\src\components\jobs\detail\JobChatsTab.tsx'
  'frontend\src\components\purchaseOrders\PoItemSearchField.tsx'
  'frontend\src\components\purchaseOrders\PurchaseOrderCreateInventoryItemCard.tsx'
  'frontend\src\components\purchaseOrders\PurchaseOrderGoodsReceiveCard.tsx'
  'frontend\src\components\purchaseOrders\PurchaseOrderLineInspector.tsx'
  'frontend\src\components\purchaseOrders\PurchaseOrderSummaryCard.tsx'
  'frontend\src\components\scheduling\ScheduleOperationCard.tsx'
  'frontend\src\lib\schedulingUtils.ts'
  'frontend\src\lib\schedulingUtils.laborQty.test.ts'
  'frontend\src\pages\jobs\JobDetail.tsx'
  'frontend\src\pages\machinistPortal\MachinistJobOperation.tsx'
  'frontend\src\pages\purchaseOrders\PurchaseOrderForm.tsx'
  'frontend\src\pages\quotations\QuotationForm.tsx'
  'frontend\src\pages\salesOrders\SalesOrderForm.tsx'
  'frontend\src\pages\salesOrders\SalesOrderPreviewModal.tsx'
  'frontend\src\types\goodsReceipt.types.ts'
)
foreach ($f in $files) {
  if (-not (Test-Path -LiteralPath (Join-Path $staging $f))) { throw "Staging me file nahi mili: $f (kuch nahi badla)" }
}

function ReadStaging([string]$f) { [System.IO.File]::ReadAllText((Join-Path $staging $f)).Replace("`r`n", "`n") }
function Swap([string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n")
  $new = $new.Replace("`r`n", "`n")
  if (-not $script:text.Contains($old)) { throw "Code match nahi hua (kuch nahi badla):`n$old" }
  $script:text = $script:text.Replace($old, $new)
}

# 1) pehle memory me apni UI changes lagao, taake fail ho to koi file na badle
$summaryRel = 'frontend\src\components\purchaseOrders\PurchaseOrderSummaryCard.tsx'
$cardRel    = 'frontend\src\components\purchaseOrders\PurchaseOrderCreateInventoryItemCard.tsx'

$text = ReadStaging $summaryRel
$rx = [regex]'(?s)<div className="relative" ref=\{addItemMenuRef\}>.*?</QuotationAnchoredMenu>\s*</div>'
if ($rx.Matches($text).Count -ne 1) { throw 'Add Item button block nahi mila (kuch nahi badla).' }
$button = @'
<div className="relative">
              <SpotlightButton
                type="button"
                variant="primary"
                onClick={() => {
                  setAdjustmentMenuOpen(false);
                  onOpenAddItem?.();
                }}
                className="q-action-btn-primary px-3 py-1 text-white bg-[#a00000] rounded hover:bg-[#8a0000] transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="q-btn-plus w-3 h-3 shrink-0" />
                <span>Add Catalogue Item</span>
              </SpotlightButton>
            </div>
'@
$m = $rx.Match($text)
$text = $text.Substring(0, $m.Index) + $button.Replace("`r`n", "`n").TrimEnd() + $text.Substring($m.Index + $m.Length)
$text = [regex]::Replace($text, '(?m)^[ \t]*(const \[addItemMenuOpen, setAddItemMenuOpen\] = useState\(false\);|const addItemMenuRef = useRef<HTMLDivElement>\(null\);|setAddItemMenuOpen\(false\);)[ \t]*\n', '')
$summaryText = $text

$text = ReadStaging $cardRel

$old = @'
      <div className="bg-[#8B0000] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between text-white gap-2 sm:gap-3">
        <h2 className="q-card-title truncate !text-white">Create Item</h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
'@
$new = @'
      {/* change4: header Quotation ke "Add Catalogue Item" jaisa */}
      <div
        className="px-3 py-2 flex items-center justify-between gap-2"
        style={{
          background: "linear-gradient(90deg, rgba(160,0,0,0.09) 0%, rgba(160,0,0,0.03) 100%)",
          borderBottom: "1px solid rgba(160,0,0,0.12)",
          borderRadius: "9px 9px 0 0",
        }}
      >
        <h2 className="truncate !m-0 !text-[13px] !leading-4 !font-bold !tracking-normal !text-slate-900">
          Add Catalogue Item
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 rounded hover:bg-[#a00000]/10 text-[#a00000] transition-colors cursor-pointer shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
'@
Swap $old $new

$old = @'
        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={!canAdd}
            onClick={() => void handleAdd()}
            className="q-action-btn-primary px-4 py-2 text-white bg-[#a00000] rounded hover:bg-[#8a0000] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs font-bold"
          >
            {saving ? "Adding__E__" : "Add to Purchase Order"}
          </button>
        </div>
'@
$new = @'
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => void handleAdd()}
          className="w-full h-11 !text-sm font-semibold text-white bg-[#8B0000] rounded-md hover:bg-[#730000] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs"
        >
          {saving ? "Adding\u2026" : "Add to Purchase Order"}
        </button>
'@
$old = $old.Replace('__E__', [string][char]0x2026)
Swap $old $new

$cardText = $text

# 2) backup (TEMP me) aur Staging se copy
$backup = Join-Path $env:TEMP ('code2-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($f in $files) {
  $dst = Join-Path $code2 $f
  if (Test-Path -LiteralPath $dst) {
    $b = Join-Path $backup $f
    New-Item -ItemType Directory -Force -Path (Split-Path $b -Parent) | Out-Null
    Copy-Item -LiteralPath $dst -Destination $b -Force
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $dst -Parent) | Out-Null
  Copy-Item -LiteralPath (Join-Path $staging $f) -Destination $dst -Force
}
[System.IO.File]::WriteAllText((Join-Path $code2 $summaryRel), $summaryText, $utf8)
[System.IO.File]::WriteAllText((Join-Path $code2 $cardRel), $cardText, $utf8)

Write-Host "change6 lag gaya: $($files.Count) files. Backup: $backup" -ForegroundColor Green