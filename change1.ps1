# change7.ps1 - Item Number dropdown + chhota black "i" tooltip. FRONTEND ONLY. (change5 ke baad)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change7.ps1
$ErrorActionPreference = "Stop"
function Stop-Patch($m) { Write-Host "STOP: $m (kuch change nahi hua)." -ForegroundColor Red; exit 1 }
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$form = "frontend\src\pages\qualityControl\QualityControlForm.tsx"
$fields = "frontend\src\components\quality\QcFields.tsx"
$help = "frontend\src\components\ui\FieldHelpHover.tsx"
$picker = "frontend\src\components\quality\QcItemPicker.tsx"
$text = @{}; $crlf = @{}
foreach ($f in @($form, $fields, $help)) {
  $p = Join-Path $root $f
  if (-not (Test-Path -LiteralPath $p)) { Stop-Patch "File nahi mili: $f" }
  $raw = [System.IO.File]::ReadAllText($p)
  $crlf[$f] = $raw.Contains("`r`n"); $text[$f] = $raw.Replace("`r`n", "`n")
}
if (Test-Path -LiteralPath (Join-Path $root $picker)) { Write-Host "Yeh change pehle se laga hua hai." -ForegroundColor Yellow; exit 0 }

function Edit($file, $pattern, $new) {
  $m = [regex]::Matches($text[$file], $pattern)
  if ($m.Count -ne 1) { Stop-Patch "Code match nahi hua: $file  [$pattern]" }
  $text[$file] = $text[$file].Remove($m[0].Index, $m[0].Length).Insert($m[0].Index, $new.Replace("`r`n", "`n"))
}
function Swap($file, $old, $new) { Edit $file ([regex]::Escape($old)) $new }

# --- Form
Swap $form 'import { FormInput, FormSelect, FormTextarea } from "../../components/quality/QcFields";' ('import { FormInput, FormSelect, FormTextarea, qcDirty } from "../../components/quality/QcFields";' + "`n" + 'import { QcItemPicker } from "../../components/quality/QcItemPicker";')
Edit $form '  const \[itemSuggestions, setItemSuggestions\][^\n]*\n' ''
Edit $form '  const \[showItemSuggestions, setShowItemSuggestions\][^\n]*\n' ''
Edit $form '  // Handle Item Number Search\n[\s\S]*?(?=  // Handle PO Search)' ''
Swap $form '  const handleSubmit' "  qcDirty.mark = () => setIsDirty(true);`n`n  const handleSubmit"
$use = @'
<div data-tutorial="qc-field-item">
                <QcItemPicker
                  value={itemNumber}
                  help={help["qc-field-item"]}
                  onPick={(code, name) => {
                    setItemNumber(code);
                    if (name !== null) setItemDescription(name);
                    setIsDirty(true);
                  }}
                />
              </div>
              
'@
Edit $form '<div className="relative qci-search" data-tutorial="qc-field-item">[\s\S]*?(?=<div className="relative" data-tutorial="qc-field-batch">)' $use

# --- Dropdown/date change par bhi "unsaved changes" warning chale
Swap $fields 'type Common = {' "export const qcDirty = { mark: () => {} };`n`ntype Common = {"
Swap $fields 'onChange={(iso) => onChange(' 'onChange={(iso) => (qcDirty.mark(), onChange)('
Swap $fields 'onChange={(v) => onChange(v)}' 'onChange={(v) => { qcDirty.mark(); onChange(v); }}'
Swap $fields 'value ? () => onChange("") : undefined' 'value ? () => { qcDirty.mark(); onChange(""); } : undefined'

# --- Tooltip: sirf Quality Inspection page par black
Swap $help 'const [hovering, setHovering] = useState(false);' "const [hovering, setHovering] = useState(false);`n  const [dark, setDark] = useState(false);"
Swap $help '    updatePosition();' "    setDark(Boolean(triggerRef.current?.closest(`".qci-page`")));`n    updatePosition();"
$tip = @'
{open &&
        dark &&
        createPortal(
          <div
            role="tooltip"
            onMouseEnter={cancelHide}
            onMouseLeave={scheduleHide}
            style={{
              position: "absolute",
              top: coords.top,
              left: coords.left,
              maxWidth: 240,
              zIndex: 9999,
              transform: coords.flip ? "translateY(-100%)" : undefined,
            }}
            className="rounded-md bg-black px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-lg"
          >
            {text}
          </div>,
          document.body
        )}

      {open &&
        !dark &&
        createPortal(
'@
Edit $help '\{open &&\s*createPortal\(' $tip

$pickerCode = @'
import React, { useEffect, useRef, useState } from "react";
import { AnimatedSelect, type AnimatedSelectOption } from "../quotations/design/AnimatedSelect";
import { QFieldShell } from "../quotations/design/QField";
import { FieldHelpHover } from "../ui/FieldHelpHover";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { api } from "../../lib/api";

type Props = {
  value: string;
  help?: string;
  /** name is null when the person keeps their own typed text. */
  onPick: (code: string, name: string | null) => void;
};

const codeOf = (item: any) => String(item.itemId || item.itemNumber || item.id);
const nameOf = (item: any) => String(item.itemName || item.itemTitle || "");

/** Item picker that opens on click, like the Customer field on Create Quotation. */
export const QcItemPicker: React.FC<Props> = ({ value, help, onPick }) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    if (!open) return;
    const current = ++run.current;
    const query = term.trim();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        let list: any[];
        if (query) {
          list = await purchaseOrderService.searchItems(query);
        } else {
          // The search endpoint returns nothing for an empty query.
          const res = await api.get("/api/items");
          list = Array.isArray(res.data) ? res.data : (res.data?.items ?? []);
        }
        if (current === run.current) setItems(list.slice(0, 50));
      } catch {
        if (current === run.current) setItems([]);
      } finally {
        if (current === run.current) setLoading(false);
      }
    }, query ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [open, term]);

  const typed = term.trim();
  const options: AnimatedSelectOption[] = items.map((item) => ({
    value: codeOf(item),
    label: codeOf(item),
    render: (
      <div className="q-opt-customer">
        <div className="min-w-0">
          <div className="q-opt-customer__name">{nameOf(item) || codeOf(item)}</div>
          <div className="q-opt-customer__sub">{codeOf(item)}</div>
        </div>
      </div>
    ),
  }));
  if (typed && !loading && !options.some((o) => o.value === typed)) {
    options.push({ value: typed, label: `Use "${typed}"` });
  }

  return (
    <QFieldShell
      label={
        <>
          <span>Item Number</span>
          {help ? <FieldHelpHover text={help} label="Item Number" /> : null}
        </>
      }
    >
      <AnimatedSelect
        ariaLabel="Item Number"
        value={value || undefined}
        valueLabel={value}
        options={options}
        placeholder="Search item"
        searchable
        filterLocal={false}
        searchValue={term}
        onSearchChange={setTerm}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setTerm("");
        }}
        loading={loading}
        emptyText="No items found"
        onClear={value ? () => onPick("", null) : undefined}
        itemHeight={46}
        minPanelWidth={0}
        onChange={(code) => {
          const item = items.find((i) => codeOf(i) === code);
          onPick(code, item ? nameOf(item) : null);
        }}
      />
    </QFieldShell>
  );
};
'@

$backup = Join-Path $root (".patch-backup\change7-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
foreach ($f in @($form, $fields, $help)) {
  Copy-Item -LiteralPath (Join-Path $root $f) -Destination $backup
  $out = $text[$f]; if ($crlf[$f]) { $out = $out.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText((Join-Path $root $f), $out, $utf8)
  Write-Host "Updated: $f" -ForegroundColor Green
}
[System.IO.File]::WriteAllText((Join-Path $root $picker), $pickerCode.Replace("`r`n", "`n"), $utf8)
Write-Host "Created: $picker`nDone. Backup: $backup" -ForegroundColor Green