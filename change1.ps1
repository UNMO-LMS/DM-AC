# change1.ps1  -  Add Catalogue Item card: design tokens + naye Ant Design field components + CSS (foundation)
#
#  Is step ma sirf TAYYARI hoti ha, card ka render change2.ps1 ma badlega:
#   1) design/tokens.ts            -> tokens.field (height / gap / padding / radius) + CSS variables (--q-field-h, --q-gap ...)
#   2) design/QCatalogFields.tsx   -> NAYI file: QReadOnlyField (Origin, UOM, Item Type, Unit Price, Material ETA)
#                                                 QCheckboxField (Free Issue Material)
#      (Qty / Markup / Unit Price editable ke liye pehle se maujood QInput use hoga, prefix ke saath)
#   3) design/catalog-card.css     -> NAYI file: card ka layout (body, 2-column grid, checkbox box) sirf tokens se
#   4) design/QuotationDesignProvider.tsx -> catalog-card.css import
#
#  Backend ko nahi cherta.  Sales Order form par koi asar nahi (sab #quotation-form ke andar scoped).
#  Safe to run twice.  Backup nahi banta.
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$what) {
  $old = LF $old; $new = LF $new
  $i = $text.IndexOf($old)
  if ($i -lt 0) { throw "Anchor nahi mila ($what). File badal chuki ha - mujhe wo file bhej do." }
  if ($text.IndexOf($old, $i + $old.Length) -ge 0) { throw "Anchor ek se zyada baar mila ($what)." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

$designDir = Join-Path $root "frontend/src/components/quotations/design"
if (-not (Test-Path $designDir)) { throw "Code2 folder se chalao (design folder nahi mila: $designDir)" }

$tokensF   = Join-Path $designDir "tokens.ts"
$providerF = Join-Path $designDir "QuotationDesignProvider.tsx"
$compF     = Join-Path $designDir "QCatalogFields.tsx"
$cssF      = Join-Path $designDir "catalog-card.css"

# ---------------------------------------------------------------- 1) tokens.ts
$tokens = LF (Read-F $tokensF)
if ($tokens -notmatch "--q-field-h") {
  $tokens = Replace-Once $tokens '  size: { control: 44, value: 14, label: 12, hint: 11, option: 36 },' @'
  size: { control: 44, value: 14, label: 12, hint: 11, option: 36 },
  /** Add Catalogue Item card: ek jagah se sab sizes (floating-label field 58px). */
  field: { height: 58, gap: 12, pad: 20, radius: 8, button: 44 },
'@ "tokens.size"
  $tokens = Replace-Once $tokens '  "--q-radius": `${tokens.radius.lg}px`,' @'
  "--q-radius": `${tokens.radius.lg}px`,
  "--q-field-h": `${tokens.field.height}px`,
  "--q-gap": `${tokens.field.gap}px`,
  "--q-pad": `${tokens.field.pad}px`,
  "--q-field-r": `${tokens.field.radius}px`,
  "--q-btn-h": `${tokens.field.button}px`,
'@ "cssVars"
  Write-F $tokensF $tokens
  Write-Host "tokens.ts updated" -ForegroundColor Green
} else { Write-Host "tokens.ts pehle se updated - skip" -ForegroundColor Yellow }

# ---------------------------------------------------------------- 2) QCatalogFields.tsx (new)
$comp = @'
import React from "react";
import { Checkbox, Input } from "antd";
import { QFieldShell } from "./QField";

type ReadOnlyProps = {
  id: string;
  label: React.ReactNode;
  value?: string | number | null;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  hint?: string;
  className?: string;
};

/** Read-only value (Item Origin, UOM, Item Type, calculated Unit Price, Material ETA). Same height / font as QInput. */
export const QReadOnlyField: React.FC<ReadOnlyProps> = ({ id, label, value, prefix, suffix, hint, className }) => {
  const text = value === undefined || value === null || value === "" ? "\u2014" : String(value);
  return (
    <QFieldShell id={id} label={label} hint={hint} className={className ? `q-f--ro ${className}` : "q-f--ro"}>
      <Input id={id} size="large" value={text} prefix={prefix} suffix={suffix} disabled />
    </QFieldShell>
  );
};

type CheckboxProps = {
  id: string;
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

/** Checkbox in a box of the same height as every other field (Free Issue Material). */
export const QCheckboxField: React.FC<CheckboxProps> = ({ id, label, checked, onChange, disabled, className }) => (
  <div className={`q-cb${checked ? " q-cb--on" : ""}${className ? ` ${className}` : ""}`}>
    <Checkbox id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}>
      {label}
    </Checkbox>
  </div>
);
'@
Write-F $compF $comp
Write-Host "QCatalogFields.tsx written" -ForegroundColor Green

# ---------------------------------------------------------------- 3) catalog-card.css (new)
$css = @'
/* catalog-card (change1): Add Catalogue Item card - layout sirf design tokens (CSS variables) se.
   Variables tokens.ts ke cssVars ma hain: --q-field-h, --q-gap, --q-pad, --q-field-r, --q-btn-h. */

#quotation-form#quotation-form .q-cat-body {
  display: flex;
  flex-direction: column;
  gap: var(--q-gap, 12px);
  padding: var(--q-pad, 20px);
}

#quotation-form#quotation-form .q-cat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--q-gap, 12px);
}

#quotation-form#quotation-form .q-cat-grid--full {
  grid-template-columns: minmax(0, 1fr);
}

@media (max-width: 640px) {
  #quotation-form#quotation-form .q-cat-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* read-only fields: same height as inputs, soft grey, readable text */
#quotation-form#quotation-form .q-f--ro .ant-input,
#quotation-form#quotation-form .q-f--ro .ant-input-affix-wrapper {
  border-radius: var(--q-field-r, 8px);
}

/* checkbox field: same height / border as other fields */
#quotation-form#quotation-form .q-cb {
  display: flex;
  align-items: center;
  height: var(--q-field-h, 58px);
  min-width: 0;
  background: var(--q-surface, #fff);
  border: 1px solid var(--q-border, #cbd5e1);
  border-radius: var(--q-field-r, 8px);
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

#quotation-form#quotation-form .q-cb:hover {
  border-color: #94a3b8;
}

#quotation-form#quotation-form .q-cb--on {
  border-color: var(--q-primary, #a00000);
  background: var(--q-primary-soft, #fdf0f0);
}

#quotation-form#quotation-form .q-cb .ant-checkbox-wrapper {
  width: 100%;
  height: 100%;
  padding: 0 14px;
  align-items: center;
  font-size: 15px;
  font-weight: 500;
  color: #334155;
}

/* submit button (change2 use karega): token height */
#quotation-form#quotation-form .q-cat-submit {
  height: var(--q-btn-h, 44px);
  border-radius: var(--q-field-r, 8px);
}
'@
Write-F $cssF $css
Write-Host "catalog-card.css written" -ForegroundColor Green

# ---------------------------------------------------------------- 4) Provider: css import
$prov = LF (Read-F $providerF)
if ($prov -notmatch "catalog-card.css") {
  $prov = Replace-Once $prov 'import "./input-floating-label.css";' @'
import "./input-floating-label.css";
import "./catalog-card.css";
'@ "provider css import"
  Write-F $providerF $prov
  Write-Host "QuotationDesignProvider.tsx updated" -ForegroundColor Green
} else { Write-Host "Provider pehle se updated - skip" -ForegroundColor Yellow }

Write-Host ""
Write-Host "change1 done. Ab 'npm run dev' chalao - UI abhi wesa hi dikhega (components tayyar ha)." -ForegroundColor Cyan
Write-Host "Agla step: change2.ps1 (Item Name, Unit Price, Markup, Qty, Lead Time naye components par)." -ForegroundColor Cyan