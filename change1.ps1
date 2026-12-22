# change1.ps1 - Inventory ke 4 quantity cards ka naya design (sirf UI)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$tabPath = Join-Path $root 'frontend\src\components\items\detail\ItemDetailInventoryTab.tsx'
$statsPath = Join-Path $root 'frontend\src\components\ui\inventory-stat-cards.tsx'
if (-not (Test-Path $tabPath)) { throw 'ItemDetailInventoryTab.tsx nahi mili. Script Code2 folder se chalayein.' }

$raw = [IO.File]::ReadAllText($tabPath, $utf8)
if ($raw.Contains('InventoryStatCards')) { Write-Host 'skip: change pehle se applied hai'; return }
$nl = if ($raw.Contains("`r`n")) { "`r`n" } else { "`n" }
$text = $raw.Replace("`r`n", "`n")
$anchor = 'import { formatItemDate'
if (-not $text.Contains($anchor)) { throw 'Match nahi mila, koi file change nahi hui.' }

if ($text.Contains('<TrackerCard')) {
  # Tracker card ke saath wale 4 cards
  $re = [regex]'(?s) {8}<div className="grid grid-cols-2 gap-4">\n {10}\{\[.*?\n {10}\)\)\}\n {8}</div>\n'
  $new = "        <InventoryStatCards inventory={inventory} />`n"
} else {
  # Purana 4-column layout
  $re = [regex]'(?s) {6}<div className="grid grid-cols-2 md:grid-cols-4 gap-4">.*?(?= {6}<div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">)'
  $new = "      <InventoryStatCards inventory={inventory} />`n`n"
}
if (-not $re.IsMatch($text)) { throw 'Cards wala hissa nahi mila, koi file change nahi hui.' }
$text = $re.Replace($text, $new, 1)
$at = $text.IndexOf($anchor)
$text = $text.Insert($at, 'import { InventoryStatCards } from "../../ui/inventory-stat-cards";' + "`n")

$stats = @'
import { motion, MotionConfig } from "framer-motion";
import { Boxes, Lock, PackageCheck, Truck } from "lucide-react";

type Props = {
  inventory?: {
    quantityOnHand?: number;
    quantityAvailable?: number;
    quantityReserved?: number;
    quantityIncoming?: number;
  } | null;
};

const STATS = [
  { key: "quantityOnHand", label: "Qty On Hand", hint: "Currently in stock", Icon: Boxes, tone: "bg-[#B91C1C] text-white" },
  { key: "quantityAvailable", label: "Qty Available", hint: "Free to use", Icon: PackageCheck, tone: "border border-[#E2E8F0] bg-white text-[#0F172A]" },
  { key: "quantityReserved", label: "Qty Reserved", hint: "Held for jobs or orders", Icon: Lock, tone: "bg-[#F1F5F9] text-[#0F172A]" },
  { key: "quantityIncoming", label: "Incoming", hint: "Expected to arrive", Icon: Truck, tone: "bg-[#2563EB] text-white" },
] as const;

export function InventoryStatCards({ inventory }: Props) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {STATS.map(({ key, label, hint, Icon, tone }) => (
          <motion.div
            key={key}
            whileHover="hover"
            variants={{ hover: { scale: 1.02 } }}
            className={`relative flex min-h-[180px] flex-col justify-between overflow-hidden rounded-xl p-6 shadow-sm transition-shadow hover:shadow-lg ${tone}`}
          >
            <h3 className="relative z-10 text-xl font-bold tracking-tight">{label}</h3>
            <div className="relative z-10">
              <p className="text-4xl font-bold tabular-nums">
                {Number(inventory?.[key] ?? 0).toLocaleString(undefined, { maximumFractionDigits: 4 })}
              </p>
              <p className="mt-1 text-sm font-semibold opacity-90">{hint}</p>
            </div>
            <motion.div
              aria-hidden
              variants={{ hover: { scale: 1.1, rotate: 3, x: -6 } }}
              className="absolute -bottom-6 -right-6 opacity-20"
            >
              <Icon className="size-36" strokeWidth={1.25} />
            </motion.div>
          </motion.div>
        ))}
      </div>
    </MotionConfig>
  );
}
'@

[IO.File]::WriteAllText($statsPath, $stats.Replace("`r`n", "`n").Replace("`n", $nl) + $nl, $utf8)
[IO.File]::WriteAllText($tabPath, $text.Replace("`n", $nl), $utf8)
Write-Host 'ok: components\ui\inventory-stat-cards.tsx' -ForegroundColor Green
Write-Host 'ok: components\items\detail\ItemDetailInventoryTab.tsx' -ForegroundColor Green