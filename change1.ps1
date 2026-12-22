# change3.ps1 - Items page: top right par "Create Item" aur "Refresh Data" buttons. Sirf frontend.
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change3.ps1
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change3.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$p = Join-Path (Get-Location).Path 'frontend/src/components/items/ItemsCatalogLayoutV2.tsx'
if (-not (Test-Path -LiteralPath $p)) { throw "File nahi mili: $p (Code2 folder se chalayein)" }
$text = [IO.File]::ReadAllText($p, $utf8)
$eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$done = $text.Contains('items-head-actions')
if ($Undo -and -not $done) { Write-Host 'Change laga hua nahi hai.'; return }
if (-not $Undo -and $done) { Write-Host 'Change pehle se laga hua hai.'; return }

function Edit([string]$old, [string]$new) {
    $old = $old.Replace("`r`n", "`n").Replace("`n", $script:eol)
    $new = $new.Replace("`r`n", "`n").Replace("`n", $script:eol)
    if ($Undo) { $old, $new = $new, $old }
    if (([regex]::Matches($script:text, [regex]::Escape($old))).Count -ne 1) { throw "Code match nahi hua, file change nahi hui: $old" }
    $script:text = $script:text.Replace($old, $new)
}

Edit 'import { AlertTriangle, Tag } from "lucide-react";' @'
import { AlertTriangle, Tag } from "lucide-react";
import { Plus, RefreshCw } from "lucide-react";
'@

Edit '<NotificationBellButton />' @'
<div className="items-head-actions flex items-center gap-3 flex-wrap justify-end">
            <button
              type="button"
              onClick={() => refetch()}
              className="flex items-center shrink-0 whitespace-nowrap px-5 py-2.5 bg-white border border-gray-300 text-gray-800 rounded-full text-[14px] font-semibold hover:bg-gray-50 transition-colors"
            >
              <RefreshCw className="w-4 h-4 mr-2" strokeWidth={2.5} />
              Refresh Data
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex items-center shrink-0 whitespace-nowrap px-6 py-2.5 bg-[#A00000] text-white rounded-full text-[14px] font-semibold hover:bg-[#8A0E1A] transition-colors shadow-[inset_4px_4px_12px_5px_#FF000096]"
            >
              <Plus className="w-4 h-4 mr-2" strokeWidth={2.5} />
              {mode === "inventory-v2" ? "Create Inventory" : "Create Item"}
            </button>
            <NotificationBellButton />
          </div>
'@

[IO.File]::WriteAllText($p, $text, $utf8)
if ($Undo) { Write-Host 'Undo ho gaya.' -ForegroundColor Green } else { Write-Host 'Done! Buttons top right par lag gaye.' -ForegroundColor Green }