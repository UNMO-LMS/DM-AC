# change1.ps1 - Goods Received UI (frontend only)
# Run:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Undo: powershell -ExecutionPolicy Bypass -File .\change1.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend/src'
if (-not (Test-Path $src)) { throw "frontend/src nahi mila. Script ko Code2 folder mein rakh kar chalao." }

$form   = 'pages/goodsReceived/GoodsReceivedForm.tsx'
$editor = 'components/goodsReceived/GrnItemsEditor.tsx'
$emp    = 'components/shared/SearchableEmployeeSelect.tsx'
$newSel = 'components/goodsReceived/GrnSelectField.tsx'
$newLed = 'components/goodsReceived/GrnLedger.tsx'
$backupBase = Join-Path $root '.patch-backup'
$utf8 = New-Object System.Text.UTF8Encoding($false)

if ($Undo) {
  $last = Get-ChildItem $backupBase -Directory -Filter 'grnui-*' -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
  if (-not $last) { throw 'Koi backup nahi mila.' }
  foreach ($f in $form, $editor, $emp) {
    Copy-Item (Join-Path $last.FullName (Split-Path $f -Leaf)) (Join-Path $src $f) -Force
  }
  foreach ($f in $newSel, $newLed) { Remove-Item (Join-Path $src $f) -ErrorAction SilentlyContinue }
  Remove-Item $last.FullName -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow
  return
}

if (Test-Path (Join-Path $src $newLed)) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }

$content = @{}; $crlf = @{}
foreach ($f in $form, $editor, $emp) {
  $raw = [IO.File]::ReadAllText((Join-Path $src $f))
  $crlf[$f] = $raw.Contains("`r`n")
  $content[$f] = $raw.Replace("`r`n", "`n")
}

# Har anchor exactly 1 dafa milna chahiye, warna kuch bhi write nahi hota
function Edit($file, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  $n = ($content[$file].Split([string[]]@($old), [StringSplitOptions]::None)).Count - 1
  if ($n -ne 1) { throw "Anchor $n dafa mila ($file): $old" }
  $content[$file] = $content[$file].Replace($old, $new)
}

# ===== Module 1: dropdown component (inputs jaisa look) =====
$selCode = @'
import { useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { AppAnchoredPanel } from "../ui/anchored-select";

export const GRN_FIELD_CLASS =
  "w-full flex items-center justify-between gap-2 rounded-lg border-2 border-gray-300 bg-white px-4 py-2.5 text-left text-sm text-gray-900 transition-shadow focus:outline-none focus:border-[#A00000] focus:ring-4 focus:ring-[#A00000]/20 disabled:bg-gray-50 disabled:cursor-not-allowed";

interface Props {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  compact?: boolean;
  ariaLabel?: string;
}

export function GrnSelectField({ value, options, onChange, disabled, placeholder = "Select...", compact, ariaLabel }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={compact ? `${GRN_FIELD_CLASS} !h-9 !px-3 !py-1` : GRN_FIELD_CLASS}
      >
        <span className={`truncate ${selected ? "" : "text-gray-400"}`}>{selected?.label ?? (value || placeholder)}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AppAnchoredPanel anchorRef={ref} isOpen={open && !disabled} onClose={() => setOpen(false)}>
        <div className="q-anchored-menu__list">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={`q-anchored-menu__option ${o.value === value ? "q-anchored-menu__option--selected" : ""}`}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
            >
              <span className="q-anchored-menu__option-label">{o.label}</span>
              {o.value === value ? <Check className="q-anchored-menu__option-check shrink-0" /> : null}
            </button>
          ))}
        </div>
      </AppAnchoredPanel>
    </>
  );
}
'@

# ===== Module 2: Transaction Ledger jaisa header, sorting, pager =====
$ledCode = @'
import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { BoxedPager } from "../ui/pagination";
import { GrnSelectField } from "./GrnSelectField";
import { grnLinePendingQty, grnLineRejectedQty } from "../../lib/grnFormUtils";
import type { GrnItemDraft } from "../../types/goodsReceipt.types";

type Sort = { key: string; asc: boolean; order: number[] } | null;

function valueOf(it: GrnItemDraft, key: string): string | number {
  if (key === "item") return String(it.itemLabel || "");
  if (key === "prev") return Number(it.previousReceivedQty ?? 0);
  if (key === "ordered") return Number(it.poOrderedQty ?? it.orderedQty ?? 0);
  if (key === "received") return Number(it.receivedQty ?? 0);
  if (key === "pending") return grnLinePendingQty(it);
  if (key === "accepted") return Number(it.acceptedQty ?? 0);
  if (key === "rejected") return Number(grnLineRejectedQty(it.receivedQty, it.acceptedQty, it.rejectedQty));
  if (key === "quality") return String(it.qualityStatus || "");
  if (key === "expected") return String(it.expectedRemainingDate || "");
  return String(it.issueNotes || "");
}

export function useGrnLedger(items: GrnItemDraft[], enabled: boolean) {
  const [sort, setSort] = useState<Sort>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Order sirf header click par banta hai, taake typing ke dauran rows jump na karein
  const order = sort && sort.order.length === items.length ? sort.order : items.map((_, i) => i);
  const rows = order.map((idx) => ({ item: items[idx], idx }));
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * pageSize;

  const toggleSort = (key: string) => {
    const asc = sort?.key === key ? !sort.asc : true;
    const next = items.map((_, i) => i).sort((a, b) => {
      const x = valueOf(items[a], key);
      const y = valueOf(items[b], key);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return asc ? r : -r;
    });
    setSort({ key, asc, order: next });
    setPage(1);
  };

  return {
    sort,
    toggleSort,
    viewRows: enabled ? rows.slice(start, start + pageSize) : rows,
    total: rows.length,
    start,
    page: current,
    totalPages,
    pageSize,
    setPage,
    setPageSize,
  };
}

type Ledger = ReturnType<typeof useGrnLedger>;

export function GrnLedgerHead({ ledger, showPrev, showAccept }: { ledger: Ledger; showPrev: boolean; showAccept: boolean }) {
  const cols = [
    { key: "item", label: "Item", cls: "min-w-[180px]" },
    ...(showPrev ? [{ key: "prev", label: "Prev.", cls: "w-20", right: true }] : []),
    { key: "ordered", label: "Ordered", cls: "w-24", right: true },
    { key: "received", label: "Received", cls: "w-28", right: true },
    { key: "pending", label: "Pending", cls: "w-24", right: true },
    ...(showAccept
      ? [
          { key: "accepted", label: "Accepted", cls: "w-28", right: true },
          { key: "rejected", label: "Rejected", cls: "w-28", right: true },
        ]
      : []),
    { key: "quality", label: "Quality", cls: "min-w-[140px]" },
    { key: "expected", label: "Expected By", cls: "w-40" },
    { key: "notes", label: "Notes", cls: "min-w-[160px]" },
  ] as { key: string; label: string; cls: string; right?: boolean }[];

  return (
    <>
      <colgroup>
        {cols.map((c) => (
          <col key={c.key} style={ledger.sort?.key === c.key ? { background: "rgba(160,0,0,0.05)" } : undefined} />
        ))}
      </colgroup>
      <thead className="bg-slate-50 border-b border-[#CBD5E1]">
        <tr>
          {cols.map((c) => {
            const active = ledger.sort?.key === c.key;
            const Icon = !active ? ArrowUpDown : ledger.sort?.asc ? ArrowUp : ArrowDown;
            return (
              <th
                key={c.key}
                aria-sort={active ? (ledger.sort?.asc ? "ascending" : "descending") : "none"}
                className={`${c.cls} border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => ledger.toggleSort(c.key)}
                  className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase hover:text-[#A00000] ${c.right ? "justify-end" : "justify-start"} ${active ? "text-[#A00000]" : "text-slate-500"}`}
                >
                  {c.label}
                  <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
    </>
  );
}

export function GrnLedgerFooter({ ledger }: { ledger: Ledger }) {
  const { total, start, viewRows, page, totalPages, pageSize, setPage, setPageSize } = ledger;
  const pages = Array.from({ length: totalPages }, (_, i) => ({ label: i + 1, targetPage: i + 1 }));
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 bg-white px-6 py-3 md:flex-row">
      <div className="flex items-center gap-3 text-sm text-gray-500">
        <span>
          Showing {total === 0 ? 0 : start + 1}-{start + viewRows.length} of {total} records
        </span>
        <div className="w-32">
          <GrnSelectField
            compact
            ariaLabel="Rows per page"
            value={String(pageSize)}
            options={[10, 25, 50].map((n) => ({ value: String(n), label: `${n} / page` }))}
            onChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
            }}
          />
        </div>
      </div>
      <BoxedPager page={page} total={totalPages} items={pages} onPage={setPage} />
    </div>
  );
}
'@

# ===== Module 3: Items table (sirf Goods Received page par ledger look) =====
Edit $editor 'const QUALITY_OPTIONS = ' @'
import { GrnLedgerFooter, GrnLedgerHead, useGrnLedger } from "./GrnLedger";
import { GrnSelectField } from "./GrnSelectField";

const QUALITY_OPTIONS = 
'@.TrimEnd("`r", "`n")
$content[$editor] = $content[$editor].Replace("const QUALITY_OPTIONS =[", "const QUALITY_OPTIONS = [")
Edit $editor '  layout?: "table" | "cards";' @'
  layout?: "table" | "cards";
  /** Transaction Ledger style table (sorting + pager). */
  ledger?: boolean;
'@
Edit $editor '  layout = "table",' @'
  layout = "table",
  ledger = false,
'@
Edit $editor '  const showPrevReceived = ' @'
  const grid = useGrnLedger(items, ledger);
  const showPrevReceived = 
'@.TrimEnd("`r", "`n")
$content[$editor] = $content[$editor].Replace("const showPrevReceived =items", "const showPrevReceived = items")
Edit $editor @'
    <div className="overflow-x-auto rounded-xl border border-gray-200">
      <table className="min-w-full text-sm">
        <thead>
'@ @'
    <div className={ledger ? "" : "rounded-xl border border-gray-200"}>
      <div className="overflow-x-auto">
      <table className={`min-w-full text-sm ${ledger ? "[&_td]:border-r [&_td]:border-slate-200 [&_td:last-child]:border-r-0 [&_td_input]:h-9" : ""}`}>
        {ledger ? (
          <GrnLedgerHead ledger={grid} showPrev={showPrevReceived} showAccept={showAcceptRejectCols} />
        ) : (
        <thead>
'@
Edit $editor @'
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((item, idx) => {
'@ @'
        </thead>
        )}
        <tbody className="divide-y divide-gray-100">
          {grid.viewRows.map(({ item, idx }) => {
'@
Edit $editor '<tr key={`${item.poItemId}-${idx}`} className="bg-white">' '<tr key={`${item.poItemId}-${idx}`} className={ledger ? "hover:bg-slate-50" : "bg-white"}>'
Edit $editor @'
                <td className="px-3 py-3">
                  <select
                    disabled={readOnly}
'@ @'
                <td className="px-3 py-3">
                  {ledger ? (
                    <GrnSelectField
                      compact
                      ariaLabel="Quality"
                      disabled={readOnly}
                      value={item.qualityStatus || "Good"}
                      options={QUALITY_OPTIONS.map((q) => ({ value: q, label: q }))}
                      onChange={(v) => updateItem(idx, { qualityStatus: v })}
                    />
                  ) : (
                  <select
                    disabled={readOnly}
'@
Edit $editor @'
                    ))}
                  </select>
                </td>
                <td className="px-3 py-3">
                  <input
                    type="date"
'@ @'
                    ))}
                  </select>
                  )}
                </td>
                <td className="px-3 py-3">
                  <input
                    type="date"
'@
Edit $editor @'
      </table>
    </div>
'@ @'
      </table>
      </div>
      {ledger ? <GrnLedgerFooter ledger={grid} /> : null}
    </div>
'@

# ===== Module 4: form fields + Items Received card =====
Edit $emp '  loading?: boolean;' @'
  loading?: boolean;
  /** Override trigger styling so it matches form inputs. */
  triggerClassName?: string;
'@
Edit $emp '  loading = false,' @'
  loading = false,
  triggerClassName,
'@
Edit $emp 'className="w-full flex items-center justify-between gap-2 h-[42px] px-3 rounded-xl border border-gray-200 bg-white text-left text-sm transition-all cursor-pointer shadow-sm hover:bg-gray-50/60 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-50"' 'className={triggerClassName ?? "w-full flex items-center justify-between gap-2 h-[42px] px-3 rounded-xl border border-gray-200 bg-white text-left text-sm transition-all cursor-pointer shadow-sm hover:bg-gray-50/60 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-50"}'

Edit $form 'import { useEmployees } from "../../hooks/useEmployees";' @'
import { useEmployees } from "../../hooks/useEmployees";
import { FormFieldLabel } from "../../components/forms/FormFieldLabel";
import { GrnSelectField, GRN_FIELD_CLASS } from "../../components/goodsReceived/GrnSelectField";
'@
Edit $form '<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">' '<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 [&_input:read-only]:bg-gray-50 [&_textarea:disabled]:bg-gray-50">'
# Purchase Order + Status: native select -> GrnSelectField (regex, block by block)
function EditBlock($file, $pattern, $new) {
  $m = [regex]::Matches($content[$file], $pattern)
  if ($m.Count -ne 1) { throw "Block $($m.Count) dafa mila ($file): $pattern" }
  $content[$file] = $content[$file].Remove($m[0].Index, $m[0].Length).Insert($m[0].Index, $new.Replace("`r`n", "`n"))
}
EditBlock $form '(?s)<label className="block text-sm font-semibold text-gray-700 mb-1">Purchase Order</label>\s*<select.*?</select>' @'
<div className="flex flex-col gap-1.5">
                    <FormFieldLabel label="Purchase Order" required />
                    <GrnSelectField
                      value={poId ? String(poId) : ""}
                      disabled={formLocked}
                      placeholder="Select purchase order..."
                      options={purchaseOrders
                        .filter((po) => !isReceivedPoStatus(String(po.status || "")))
                        .map((po) => ({
                          value: String(po.id),
                          label: `${po.poNumber || `PO-${po.id}`} - ${po.vendor?.vendorName || "No vendor"}`,
                        }))}
                      onChange={(v) => {
                        handlePoChange(v);
                        markDirty();
                      }}
                    />
                  </div>
'@
EditBlock $form '(?s)<div>\s*<label className="block text-sm font-semibold text-gray-700 mb-1">Received By</label>' @'
<div className="flex flex-col gap-1.5">
                <FormFieldLabel label="Received By" />
'@.TrimEnd("`r", "`n")
Edit $form '                  disabled={formLocked}
                  onChange={(name) => {' '                  disabled={formLocked}
                  dropdownPortal
                  triggerClassName={GRN_FIELD_CLASS}
                  onChange={(name) => {'
EditBlock $form '(?s)<div>\s*<label className="block text-sm font-semibold text-gray-700 mb-1">Status</label>\s*<select.*?</select>' @'
<div className="flex flex-col gap-1.5">
                <FormFieldLabel label="Status" />
                <GrnSelectField
                  value={String(status || "").toLowerCase().includes("partial") ? "Partially Received" : "Received"}
                  disabled={formLocked}
                  options={GRN_STATUSES.map((s) => ({ value: s, label: s }))}
                  onChange={(v) => {
                    setStatus(v);
                    markDirty();
                  }}
                />
'@.TrimEnd("`r", "`n")

EditBlock $form '<FormSection\s+icon=\{<Package[\s\S]*?subtitle=\{\s*isFreeIssue[\s\S]*?"Line-level quantities and quality"\s*\}\s*>' @'
<div className="bg-white rounded-xl border-2 border-gray-300 shadow-md overflow-hidden">
            <div className="px-3.5 py-2.5 min-h-[57px] flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-[#A00000]" />
                <div>
                  <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Items Received</h3>
                  <p className="text-xs text-gray-500">
                    {isFreeIssue ? "Customer-supplied BOM / material lines for this job" : "Line-level quantities and quality"}
                  </p>
                </div>
              </div>
              <span className="text-sm font-semibold text-[#0F172A]">Total: {items.length}</span>
            </div>
'@
Edit $form @'
              onChange={setItems}
              readOnly={formLocked}
'@ @'
              onChange={(next) => {
                setItems(next);
                markDirty();
              }}
              ledger
              readOnly={formLocked}
'@
Edit $form 'className="mt-3 text-sm text-amber-700' 'className="m-3 text-sm text-amber-700'
EditBlock $form '</FormSection>(?=\s*<FormSection\s+icon=\{<Paperclip)' '</div>'

# ===== Sab anchors OK: backup + write =====
$bk = Join-Path $backupBase ('grnui-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force $bk | Out-Null
foreach ($f in $form, $editor, $emp) {
  Copy-Item (Join-Path $src $f) $bk
  $out = $content[$f]; if ($crlf[$f]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText((Join-Path $src $f), $out, $utf8)
  Write-Host "Updated  $f" -ForegroundColor Green
}
[IO.File]::WriteAllText((Join-Path $src $newSel), $selCode, $utf8)
[IO.File]::WriteAllText((Join-Path $src $newLed), $ledCode, $utf8)
Write-Host "Created  $newSel`nCreated  $newLed`nDone. Backup: $bk" -ForegroundColor Green