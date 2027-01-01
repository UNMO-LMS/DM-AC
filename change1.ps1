# change2.ps1 - Purchase Planning: layout wala shimmer, naye filter tabs, behtar table
# Sirf frontend. Backup nahi banta.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend\src'
$dir = Join-Path $src 'components\purchase-planning'
$pagePath = Join-Path $src 'pages\purchasePlanning\PurchasePlanning.tsx'
$rowPath = Join-Path $dir 'PlanningRow.tsx'
if (-not (Test-Path $pagePath)) { throw 'PurchasePlanning.tsx nahi mila. Script ko Code2 folder mein rakho.' }
if (Test-Path (Join-Path $dir 'PlanningSkeleton.tsx')) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }

$utf8 = New-Object System.Text.UTF8Encoding($false)
function LF([string]$s) { $s.Replace("`r`n", "`n") }
$errors = @()

$pageRaw = [IO.File]::ReadAllText($pagePath)
$page = LF $pageRaw
function Edit([string]$old, [string]$new) {
  $o = LF $old
  $found = $script:page.Split([string[]]@($o), [StringSplitOptions]::None).Length - 1
  if ($found -ne 1) { $script:errors += "PurchasePlanning.tsx : code match nahi hua: $($o.Trim().Split("`n")[0])"; return }
  $script:page = $script:page.Replace($o, (LF $new))
}

Edit (@'
import { PlanningTypeLegend } from "../../components/purchase-planning/PlanningTypeLegend";
'@ + "`n") (@'
import { PlanningTypeLegend } from "../../components/purchase-planning/PlanningTypeLegend";
import { PlanningFilterTabs } from "../../components/purchase-planning/PlanningFilterTabs";
import { PlanningKpiSkeleton, PlanningTableSkeleton } from "../../components/purchase-planning/PlanningSkeleton";
'@ + "`n")
Edit (@'
        <PlanningKpiCards cards={kpiCards} activeId={filter} onSelect={selectFilter} />
'@ + "`n") (@'
        {loading && demandLines.length === 0 ? (
          <PlanningKpiSkeleton />
        ) : (
          <PlanningKpiCards cards={kpiCards} activeId={filter} onSelect={selectFilter} />
        )}
'@ + "`n")
$rx = '<div className="text-gray-600 py-12 text-center">Computing demand aggregation[^<]*</div>'
if ([regex]::Matches($page, $rx).Count -ne 1) { $errors += 'PurchasePlanning.tsx : loading text nahi mila' }
else { $page = [regex]::Replace($page, $rx, '<PlanningTableSkeleton />') }
Edit (@'
              <div data-tutorial="pp-filters" className="flex max-w-full overflow-x-auto gap-0.5 p-[3px] rounded-[9px] bg-[#EEEEF0]">
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    data-tutorial={tab.id === "batchable" ? "pp-batchable" : undefined}
                    aria-pressed={filter === tab.id}
                    onClick={() => selectFilter(tab.id)}
                    className={`h-[30px] px-3 rounded-[7px] whitespace-nowrap text-[12px] cursor-pointer transition-colors duration-150 ${
                      filter === tab.id ? "bg-[#A90000] text-white font-semibold" : "text-[#555B66] font-medium hover:bg-white/70"
                    }`}
                  >
                    {tab.label} ({applyFilter(demandLines, tab.id).length})
                  </button>
                ))}
              </div>
'@ + "`n") (@'
              <PlanningFilterTabs
                tabs={FILTER_TABS.map((tab) => ({ ...tab, count: applyFilter(demandLines, tab.id).length }))}
                active={filter}
                onSelect={selectFilter}
              />
'@ + "`n")
Edit (@'
bg-white rounded-[11px] border border-[#E5E7EB] shadow-[0_1px_3px_rgba(0,0,0,0.025)] overflow-hidden
'@) (@'
bg-white rounded-xl border border-[#E5E7EB] shadow-[0_4px_16px_rgba(16,24,40,0.06)] overflow-hidden
'@)
Edit (@'
bg-[#F5F5F6] border-b border-[#E5E7EB]
'@) (@'
bg-[#FAFAFB] border-b border-[#E5E7EB]
'@)
Edit (@'
className={`h-12 px-2 text-[11px] font-semibold uppercase tracking-[0.3px] ${
                                  i === 0 ? "text-left pl-5" : "text-center"
                                }
'@) (@'
className={`h-11 px-3 text-[11px] font-semibold uppercase tracking-[0.4px] ${
                                  i === 0 ? "text-left pl-5" : i <= 4 ? "text-right" : "text-center"
                                }
'@)
Edit (@'
divide-y divide-[#ECEEF1]
'@) (@'
divide-y divide-[#F0F1F3]
'@)

# PlanningRow.tsx poori replace hoti hai, is liye pehle check ke us mein koi aur change to nahi
$rowRaw = [IO.File]::ReadAllText($rowPath)
$sha = [Security.Cryptography.SHA256]::Create()
$hash = -join ($sha.ComputeHash($utf8.GetBytes((LF $rowRaw))) | ForEach-Object { $_.ToString('x2') })
if ($hash -ne '10fba8ea474c0ce6f7110aa46ee5cf4707e0fa0aece6b8d9a98f08b91f2817c8') { $errors += 'PlanningRow.tsx GitHub wale code se mukhtalif hai' }

if ($errors.Count) {
  Write-Host 'Koi file change nahi hui:' -ForegroundColor Red
  $errors | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}

$skeleton = @'
const bar = (cls: string) => <span className={`ui-shimmer block rounded-md ${cls}`} />;

const CARDS = [
  "bg-[#F9E9E9]",
  "bg-[#EFF6FF]",
  "bg-[#F5F3FF]",
  "bg-[#FEF2F2]",
  "bg-[#FFFBEB]",
];

/** KPI cards jaisi shakal wala shimmer. */
export function PlanningKpiSkeleton() {
  return (
    <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-5 gap-2" aria-hidden>
      {CARDS.map((tone) => (
        <div key={tone} className={`flex items-start justify-between gap-2 min-h-[66px] rounded-[9px] px-3 py-2 ${tone}`}>
          <div className="space-y-2.5 pt-0.5">
            {bar("h-2.5 w-24")}
            {bar("h-5 w-9")}
          </div>
          {bar("h-2.5 w-14 mt-0.5")}
        </div>
      ))}
    </div>
  );
}

/** Tabs, search, table aur footer ki jagah same layout ka shimmer. */
export function PlanningTableSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading purchase planning">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 p-1 rounded-xl bg-[#EEEEF1]">
          {["w-16", "w-24", "w-28", "w-24", "w-24"].map((w, i) => (
            <span key={i} className={`ui-shimmer block h-8 rounded-lg ${w}`} />
          ))}
        </div>
        {bar("h-9 w-full sm:w-[260px]")}
      </div>
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        <div className="min-w-[940px]">
          <div className="grid grid-cols-[34%_12%_9%_10%_12%_10%_13%] items-center h-11 bg-[#FAFAFB] border-b border-[#E5E7EB]">
            <div className="pl-5">{bar("h-2.5 w-20")}</div>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="px-3 flex justify-end">{bar("h-2.5 w-14")}</div>
            ))}
            <div className="flex justify-center">{bar("h-2.5 w-16")}</div>
            <div className="flex justify-center">{bar("h-2.5 w-12")}</div>
          </div>
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="grid grid-cols-[34%_12%_9%_10%_12%_10%_13%] items-center h-[76px] border-b border-[#F0F1F3] last:border-0">
              <div className="flex items-center gap-3 pl-5">
                {bar("h-10 w-10 shrink-0 !rounded-lg")}
                <div className="space-y-2">
                  {bar(row % 2 ? "h-3 w-44" : "h-3 w-56")}
                  {bar("h-2.5 w-32")}
                  {bar("h-4 w-20 !rounded-full")}
                </div>
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="px-3 flex justify-end">{bar("h-3 w-8")}</div>
              ))}
              <div className="flex justify-center">{bar("h-6 w-10 !rounded-full")}</div>
              <div className="flex justify-center">{bar("h-7 w-24 !rounded-full")}</div>
            </div>
          ))}
        </div>
      </div>
      {bar("h-2.5 w-72")}
    </div>
  );
}
'@

$tabs = @'
import { motion, useReducedMotion } from "framer-motion";
import type { PlanningFilter } from "../../types/purchasePlanning.types";

interface Tab {
  id: PlanningFilter;
  label: string;
  count: number;
}

/** Segmented control: selected pill ek tab se doosre tab tak slide karti hai. */
export function PlanningFilterTabs({
  tabs,
  active,
  onSelect,
}: {
  tabs: Tab[];
  active: PlanningFilter;
  onSelect: (id: PlanningFilter) => void;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div data-tutorial="pp-filters" className="flex max-w-full overflow-x-auto gap-1 p-1 rounded-xl bg-[#EEEEF1] border border-[#E4E5E9]">
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            data-tutorial={tab.id === "batchable" ? "pp-batchable" : undefined}
            aria-pressed={selected}
            onClick={() => onSelect(tab.id)}
            className={`relative h-8 px-3 rounded-lg whitespace-nowrap text-[12px] font-semibold cursor-pointer transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A90000]/50 ${
              selected ? "text-white" : "text-[#555B66] hover:text-[#A90000] hover:bg-[#FCE8E8]"
            }`}
          >
            {selected ? (
              <motion.span
                layoutId="pp-filter-pill"
                className="absolute inset-0 rounded-lg bg-gradient-to-b from-[#C01414] to-[#970000] shadow-[0_2px_8px_rgba(169,0,0,0.28)]"
                transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.label}
              <span
                className={`min-w-[20px] h-[18px] px-1.5 inline-flex items-center justify-center rounded-full text-[10.5px] tabular-nums ${
                  selected ? "bg-white/20 text-white" : "bg-white text-[#626772]"
                }`}
              >
                {tab.count}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
'@

$row = @'
import type { DemandLine } from "../../types/purchasePlanning.types";
import { SalesOrderCountBadge } from "./SalesOrderCountBadge";
import { PlanningItemCell } from "./PlanningItemCell";
import { openPlanningPurchaseOrderDraft } from "../../lib/planningPurchaseOrderDraft";

function fmtQty(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}

export function PlanningRow({
  line,
  selected,
  onSelect,
}: {
  line: DemandLine;
  selected: boolean;
  onSelect: () => void;
}) {
  const distinctSoCount = new Set(line.linkedSalesOrders.map((o) => o.soId)).size;
  const isPurchase = line.procurementAction === "purchase";

  return (
    <tr
      onClick={onSelect}
      aria-selected={selected}
      className={`cursor-pointer transition-colors duration-150 ${
        selected
          ? "bg-[#FDECEC] shadow-[inset_3px_0_0_#A90000]"
          : "even:bg-[#FCFCFD] hover:bg-[#FFF5F5] hover:shadow-[inset_3px_0_0_#F0A3A3]"
      }`}
    >
      <td className="pl-5 pr-2 py-3 align-middle">
        <PlanningItemCell line={line} />
      </td>
      <td className="px-3 py-3 text-right text-[13px] font-semibold tabular-nums text-[#30343B]">{fmtQty(line.totalRequiredQty)}</td>
      <td className={`px-3 py-3 text-right text-[13px] tabular-nums ${line.onHandQty > 0 ? "text-[#30343B]" : "text-[#A3A8B1]"}`}>
        {fmtQty(line.onHandQty)}
      </td>
      <td className={`px-3 py-3 text-right text-[13px] tabular-nums ${line.incomingQty > 0 ? "font-semibold text-[#2563EB]" : "text-[#A3A8B1]"}`}>
        {fmtQty(line.incomingQty)}
      </td>
      <td className="px-3 py-3 text-right">
        <span
          className={`inline-flex min-w-[40px] justify-end rounded-md px-2 py-0.5 text-[13px] font-bold tabular-nums ${
            line.netRequiredQty > 0 ? "bg-[#FEECEC] text-[#B00000]" : "text-[#A3A8B1]"
          }`}
        >
          {fmtQty(line.netRequiredQty)}
        </span>
      </td>
      <td className="px-2 py-3 text-center">
        {distinctSoCount > 0 ? (
          <SalesOrderCountBadge count={distinctSoCount} orders={line.linkedSalesOrders} />
        ) : (
          <span className="text-xs text-gray-400">__EMDASH__</span>
        )}
      </td>
      <td className="px-2 py-3 text-center" onClick={(e) => e.stopPropagation()}>
        {line.netRequiredQty <= 0 ? (
          <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap border border-[#86EFAC] bg-[#F0FDF4] text-[#16A34A]">Covered</span>
        ) : line.procurementAction === "manufacture" ? (
          <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap border border-purple-100 bg-purple-50 text-purple-700">
            Plan production
          </span>
        ) : line.isBatchable ? (
          <button
            type="button"
            onClick={() => openPlanningPurchaseOrderDraft(line)}
            className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#A90000] text-white hover:bg-[#850000] cursor-pointer transition-colors"
          >
            Batch {distinctSoCount} orders __ARROW__
          </button>
        ) : (
          <button
            type="button"
            onClick={() => isPurchase ? openPlanningPurchaseOrderDraft(line) : undefined}
            className="inline-flex items-center justify-center h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#A90000] text-white hover:bg-[#850000] cursor-pointer transition-colors"
          >
            Create PO
          </button>
        )}
      </td>
    </tr>
  );
}
'@
$row = $row.Replace('__EMDASH__', [string][char]0x2014).Replace('__ARROW__', [string][char]0x2192)

function Save([string]$path, [string]$text, [bool]$crlf) {
  $t = (LF $text).TrimEnd("`n") + "`n"
  if ($crlf) { $t = $t.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $t, $utf8)
  Write-Host "Saved: $path"
}
$win = $pageRaw.Contains("`r`n")
Save $pagePath $page $win
Save $rowPath $row $win
Save (Join-Path $dir 'PlanningFilterTabs.tsx') $tabs $win
Save (Join-Path $dir 'PlanningSkeleton.tsx') $skeleton $win
Write-Host 'Done. Browser mein Ctrl+F5 karein.' -ForegroundColor Green