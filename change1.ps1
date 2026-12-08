# change9.ps1 - Quotation dropdowns -> combobox + thin gray scrollbar
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
if (-not (Test-Path (Join-Path $root "frontend/src/components/quotations"))) { throw "Code2 folder se chalao." }
$backup = Join-Path $root ("_backup/change9-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
$pending = [ordered]@{}

function Read-File($rel) { [IO.File]::ReadAllText((Join-Path $root $rel), $utf8) }

Write-Host "Step 1/4: combobox component" -ForegroundColor Cyan
$pending["frontend/src/components/ui/app-combobox.tsx"] = @'
import { Combobox as Base } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import React, { useId, useState } from "react";
import { cn } from "@/lib/utils";

export type ComboOption = { value: string; label: string; node?: React.ReactNode; disabled?: boolean };

type Props = {
  value: string;
  options: ComboOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  searchable?: boolean;
  "aria-label"?: string;
  title?: string;
  id?: string;
};

export function AppCombobox({ value, options, onChange, placeholder = "Select", className, searchable, ...rest }: Props) {
  const highlightId = useId();
  const [active, setActive] = useState<string>();
  const selected = options.find((o) => o.value === value) ?? null;
  const showSearch = searchable ?? options.length > 4;

  return (
    <Base.Root<ComboOption>
      items={options}
      value={selected}
      onValueChange={(o) => o && onChange(o.value)}
      onItemHighlighted={(o) => setActive(o?.value)}
      isItemEqualToValue={(a, b) => a.value === b.value}
      itemToStringLabel={(o) => o.label}
      disabled={rest.disabled}
    >
      <Base.Trigger {...rest} className={cn("group flex items-center justify-between gap-2 text-left outline-none disabled:cursor-not-allowed disabled:opacity-60", className)}>
        <span className="min-w-0 flex-1 truncate">
          {selected ? (selected.node ?? selected.label) : <span className="text-slate-400">{placeholder}</span>}
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-data-[popup-open]:rotate-180" />
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner sideOffset={4} align="start" className="z-[100000] outline-none">
          <Base.Popup className="min-w-[max(var(--anchor-width),160px)] max-w-[var(--available-width)] origin-[var(--transform-origin)] overflow-hidden rounded-lg border border-slate-200 bg-white text-xs text-slate-900 shadow-xl transition duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            {showSearch ? (
              <Base.Input placeholder="Search..." className="w-full border-b border-slate-100 px-3 py-2 outline-none placeholder:text-slate-400" />
            ) : null}
            <Base.Empty className="px-3 py-4 text-center text-slate-500 empty:hidden">No results found.</Base.Empty>
            <Base.List className="app-scroll max-h-60 overflow-y-auto overscroll-contain p-1 empty:p-0">
              {(o: ComboOption) => (
                <Base.Item key={o.value} value={o} disabled={o.disabled} className="relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-2 data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
                  {active === o.value ? (
                    <motion.span layoutId={highlightId} className="absolute inset-0 rounded-md bg-slate-100" transition={{ type: "spring", stiffness: 460, damping: 40 }} />
                  ) : null}
                  <span className="relative flex-1">{o.node ?? o.label}</span>
                  <span className="relative flex size-3.5 items-center justify-center text-primary">
                    <Base.ItemIndicator render={<motion.span initial={{ scale: 0.5, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} />}>
                      <Check className="size-3.5" strokeWidth={3} />
                    </Base.ItemIndicator>
                  </span>
                </Base.Item>
              )}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function readOptions(children: React.ReactNode): ComboOption[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<React.OptionHTMLAttributes<HTMLOptionElement>>(child)) return [];
    if (child.type !== "option") return readOptions(child.props.children);
    const label = textOf(child.props.children);
    return [{ value: String(child.props.value ?? label), label, disabled: child.props.disabled }];
  });
}

type AppSelectProps = {
  value?: string | number | readonly string[];
  onChange?: (e: { target: { value: string } }) => void;
  onClick?: (e: React.MouseEvent) => void;
  children?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
  id?: string;
};

/** Drop-in replacement for a controlled native <select> with <option> children. */
export function AppSelect({ value, onChange, onClick, children, ...rest }: AppSelectProps) {
  return (
    <span className="contents" onClick={onClick}>
      <AppCombobox {...rest} value={String(value ?? "")} options={readOptions(children)} onChange={(v) => onChange?.({ target: { value: v } })} />
    </span>
  );
}
'@

Write-Host "Step 2/4: Quotation form fields" -ForegroundColor Cyan
$pending["frontend/src/components/quotations/design/QuotationAntSelect.tsx"] = @'
import React from "react";
import { Tag } from "antd";
import { AppCombobox } from "../../ui/app-combobox";
import {
  getQuotationFieldFillClass,
  getQuotationStatusFieldBoxClass,
  getQuotationStatusValueClass,
} from "../quotationFieldUtils";
import "./select.css";

type Option = { value: string; label: string; disabled?: boolean };

type Props = {
  label: React.ReactNode;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  fieldBoxClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  tierField?: boolean;
  statusPartial?: boolean;
  statusField?: boolean;
};

const STATUS_DOT: Record<string, string> = {
  draft: "#F59E0B",
  ready: "#0EA5E9",
  pending: "#F97316",
  sent: "#3B82F6",
  approved: "#16A34A",
  won: "#16A34A",
  "partially won": "#F19B13",
  completed: "#15803D",
  rejected: "#DC2626",
};

const PRIORITY_COLOR: Record<string, string> = {
  Low: "green",
  Medium: "gold",
  High: "volcano",
  Urgent: "red",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  GBP: "\u00a3",
  EUR: "\u20ac",
  USD: "$",
  CAD: "C$",
  AUD: "A$",
};

function renderOption(value: string, label: string, status: boolean) {
  if (status) {
    return (
      <span className="flex items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: STATUS_DOT[value.toLowerCase()] ?? "#94A3B8" }}
        />
        {label}
      </span>
    );
  }
  if (PRIORITY_COLOR[value]) {
    return <Tag color={PRIORITY_COLOR[value]}>{label}</Tag>;
  }
  if (CURRENCY_SYMBOL[value]) {
    return (
      <span className="flex items-center gap-2">
        <span className="inline-block w-6 text-slate-500">{CURRENCY_SYMBOL[value]}</span>
        {label}
      </span>
    );
  }
  return label;
}

export const QuotationAntSelect: React.FC<Props> = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  fieldBoxClassName = "",
  inputClassName = "",
  labelClassName = "",
  tierField = false,
  statusPartial = false,
  statusField = false,
}) => {
  const items = options.filter((o) => o.value !== "" && !o.disabled);
  const fill = getQuotationFieldFillClass(value, { tier: tierField });
  const statusBox = statusField
    ? getQuotationStatusFieldBoxClass(value) || (statusPartial ? "q-field-box--status" : "")
    : "";
  const valueClass = statusField ? getQuotationStatusValueClass(value) : "";
  const searchable = items.length > 4 && !statusField;

  return (
    <div
      className={`q-field-box q-ant-field relative ${fill} ${statusBox} ${
        disabled ? "q-field-box--readonly" : ""
      } ${fieldBoxClassName}`}
    >
      <span className={`q-field-label q-ant-field__label ${labelClassName}`}>{label}</span>
      <AppCombobox
        className={`q-app-select ${valueClass} ${inputClassName}`}
        aria-label={typeof label === "string" ? label : "Status"}
        value={value}
        disabled={disabled}
        onChange={onChange}
        searchable={searchable}
        options={items.map((o) => ({ value: o.value, label: o.label, node: renderOption(o.value, o.label, statusField) }))}
      />
    </div>
  );
};
'@

$pending["frontend/src/components/quotations/design/select.css"] = @'
.q-ant-field .q-ant-field__label {
  position: relative;
  z-index: 1;
  pointer-events: none;
}

.q-ant-field .q-app-select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 14px 11px 0;
  background: transparent;
  font-size: 12px;
  font-weight: 500;
}

.q-ant-field .q-app-select .ant-tag {
  margin: 0;
  font-size: 10px;
  line-height: 16px;
}
'@

Write-Host "Step 3/4: native selects (items table, drawer, routing, history)" -ForegroundColor Cyan
$targets = @{
    "frontend/src/pages/quotations/QuotationItemsCanvas.tsx" = "../../components/ui/app-combobox"
    "frontend/src/components/quotations/CreateManualItemDrawer.tsx" = "../ui/app-combobox"
    "frontend/src/components/quotations/QuotationEditHistoryPanel.tsx" = "../ui/app-combobox"
    "frontend/src/components/quotations/QuotationRoutingOperationDetailPanel.tsx" = "../ui/app-combobox"
}
foreach ($rel in $targets.Keys) {
    $c = Read-File $rel
    if ($c.Contains("AppSelect")) { Write-Host "Skip (applied): $rel"; continue }
    if ($c -notmatch '<select\b') { throw "select nahi mila: $rel (koi file change nahi hui)" }
    $c = [regex]::Replace($c, '<select\b', '<AppSelect')
    $c = $c.Replace('</select>', '</AppSelect>')
    $pending[$rel] = "import { AppSelect } from `"$($targets[$rel])`";`n" + $c
}

Write-Host "Step 4/4: thin gray scrollbar" -ForegroundColor Cyan
$cssRel = "frontend/src/styles/dropdown-tokens.css"
$css = Read-File $cssRel
if (-not $css.Contains("app-thin-scroll")) {
    $pending[$cssRel] = $css + @'

/* app-thin-scroll: thin gray scrollbar for dropdowns */
.app-scroll,
[role="listbox"],
[class*="q-anchored-menu"],
.ant-select-dropdown * {
  scrollbar-width: thin;
  scrollbar-color: #cbd5e1 transparent;
}
.ant-select-dropdown .ant-select-item-option-content { min-width: 0; }
.ant-select-dropdown [class*="scrollbar-thumb"] { background: #cbd5e1 !important; }
'@
}

foreach ($rel in $pending.Keys) {
    $path = Join-Path $root $rel
    if (Test-Path $path) {
        $copy = Join-Path $backup $rel
        New-Item -ItemType Directory -Force (Split-Path $copy) | Out-Null
        Copy-Item $path $copy
    }
    [IO.File]::WriteAllText($path, $pending[$rel], $utf8)
    Write-Host "Written: $rel" -ForegroundColor Green
}

if (-not (Read-File "frontend/package.json").Contains("@base-ui/react")) {
    npm install "@base-ui/react" --workspace=frontend
    if ($LASTEXITCODE -ne 0) { throw "npm install fail hua." }
}
Write-Host "change9 done. Ab .\run-dev.ps1 chalao." -ForegroundColor Green