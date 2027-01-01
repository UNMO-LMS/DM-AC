# change5.ps1 - Quality Inspection fields, Create Quotation jaise + simple "i" icon. FRONTEND ONLY.
# Repo root (Code2) se chalayen:  powershell -ExecutionPolicy Bypass -File .\change5.ps1
$ErrorActionPreference = "Stop"
function Stop-Patch($msg) { Write-Host "STOP: $msg (kuch bhi change nahi hua)." -ForegroundColor Red; exit 1 }
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf($rel) {
  $p = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $p)) { Stop-Patch "File nahi mili: $rel" }
  [System.IO.File]::ReadAllText($p).Replace("`r`n", "`n")
}
$form = "frontend\src\pages\qualityControl\QualityControlForm.tsx"
$css = "frontend\src\pages\qualityControl\qualityInspectionForm.css"
$date = "frontend\src\components\quotations\design\QDatePicker.tsx"
$fields = "frontend\src\components\quality\QcFields.tsx"
$targets = @($form, $css, $date)
$text = @{}; $crlf = @{}
foreach ($rel in $targets) {
  $text[$rel] = Read-Lf $rel
  $crlf[$rel] = [System.IO.File]::ReadAllText((Join-Path $root $rel)).Contains("`r`n")
}
if (Test-Path -LiteralPath (Join-Path $root $fields)) { Write-Host "Yeh change pehle se laga hua hai." -ForegroundColor Yellow; exit 0 }

$edits = @()

# --- Edit 1
$old = @'
  label: string;
  /** yyyy-mm-dd or "" */

'@
$new = @'
  label: string;
  /** Extra content after the label, e.g. a help icon. */
  labelExtra?: React.ReactNode;
  /** yyyy-mm-dd or "" */

'@
$edits += ,@($date, $old, $new)

# --- Edit 2
$old = @'
required = false, min }: Props) {
'@
$new = @'
required = false, min, labelExtra }: Props) {
'@
$edits += ,@($date, $old, $new)

# --- Edit 3
$old = @'
<QFieldShell label={label} required={required}
'@
$new = @'
<QFieldShell label={labelExtra ? <><span>{label}</span>{labelExtra}</> : label} required={required}
'@
$edits += ,@($date, $old, $new)

# --- Edit 4
$old = @'
import { FormInput } from "../../components/forms/FormInput";
import { FormTextarea } from "../../components/forms/FormTextarea";

'@
$new = @'
import { FormInput, FormSelect, FormTextarea } from "../../components/quality/QcFields";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";

'@
$edits += ,@($form, $old, $new)

# --- Edit 5
$old = @'
import { FormSelect } from "../../components/forms/FormSelect";

'@
$new = @'

'@
$edits += ,@($form, $old, $new)

# --- Edit 6
$old = @'
      <form onSubmit={handleSubmit}
'@
$new = @'
      <QuotationDesignProvider>
      <form onSubmit={handleSubmit}
'@
$edits += ,@($form, $old, $new)

# --- Edit 7
$old = @'
      </form>
    </>
'@
$new = @'
      </form>
      </QuotationDesignProvider>
    </>
'@
$edits += ,@($form, $old, $new)

# --- Edit 8
$old = @'
<div className="qci-page">
          <QualityInspectionHeader
'@
$new = @'
<div id="quotation-form" className="qci-page">
          <QualityInspectionHeader
'@
$edits += ,@($form, $old, $new)

# --- Edit 9
$old = @'
/* Labels aur fields */
.qci-page label, .qci-page .qci-label { font-size: 9.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.3px; color: #666; }
.qci-label { display: block; margin-bottom: 4px; }
.qci-page [role="button"][aria-label^="Help"] { width: 15px; height: 15px; border-width: 1px; }
.qci-page [role="button"][aria-label^="Help"] svg { width: 9px; height: 9px; }
.qci-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.qci-full { grid-column: 1 / -1; }
@container qci (min-width: 360px) { .qci-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container qci (min-width: 560px) { .qci-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.qci-page .qci-grid > *, .qci-page .qci-side .flex-col { gap: 4px; }
.qci-page .qci-grid input, .qci-page .qci-grid select, .qci-page .qci-grid textarea, .qci-page .qci-side input:not([type="file"]), .qci-page .qci-side select, .qci-page .qci-side textarea, .qci-page .qci-control {
  width: 100%; border: 1px solid #e5e7eb; border-radius: 5px; background-color: #fff; padding: 0 9px; font-size: 11px; font-weight: 600; color: #252525; outline: none; transition: border-color 150ms ease, box-shadow 150ms ease;
}
.qci-page .qci-grid input, .qci-page .qci-grid select, .qci-page .qci-side input:not([type="file"]), .qci-page .qci-side select, .qci-page input.qci-control, .qci-page select.qci-control { height: 32px; }
.qci-page textarea { min-height: 64px; padding: 8px 9px !important; resize: vertical; }
.qci-page input::placeholder, .qci-page textarea::placeholder { font-weight: 400; color: #999; }
.qci-page input:focus, .qci-page select:focus, .qci-page textarea:focus { border-color: #a8000a !important; box-shadow: 0 0 0 2px rgba(168, 0, 10, 0.15); }
.qci-page .qci-grid input[aria-invalid="true"] { border-color: #dc2626; background-color: #fff8f8; }
.qci-page .qci-grid [aria-invalid="true"] + span { font-size: 10px; }
.qci-page .qci-search input {
  padding-left: 28px; background-repeat: no-repeat; background-position: 9px center;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23999999' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='8'/%3E%3Cpath d='m21 21-4.3-4.3'/%3E%3C/svg%3E");
}

'@
$new = @'
/* Labels aur fields. Form ke fields Create Quotation ki styling lete hain; neeche ke rules sirf row editors ke liye. */
.qci-page label:not(.q-f__label), .qci-page .qci-label { font-size: 9.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.3px; color: #666; }
.qci-label { display: block; margin-bottom: 4px; }
.qci-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
.qci-full { grid-column: 1 / -1; }
@container qci (min-width: 360px) { .qci-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container qci (min-width: 560px) { .qci-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.qci-page .qci-control {
  width: 100%; border: 1px solid #e5e7eb; border-radius: 5px; background-color: #fff; padding: 0 9px; font-size: 11px; font-weight: 600; color: #252525; outline: none; transition: border-color 150ms ease, box-shadow 150ms ease;
}
.qci-page input.qci-control, .qci-page select.qci-control { height: 32px; }
.qci-page textarea:not(.ant-input) { min-height: 64px; padding: 8px 9px; resize: vertical; }
.qci-page .qci-control::placeholder { font-weight: 400; color: #999; }
.qci-page .qci-control:focus { border-color: #a8000a; box-shadow: 0 0 0 2px rgba(168, 0, 10, 0.15); }
.qci-search-icon { width: 13px; height: 13px; color: #64748b; }
#quotation-form#quotation-form.qci-page { padding-bottom: 0; }

/* Simple "i" help icon */
.qci-page [role="button"][aria-label^="Help"] { width: 14px; height: 14px; margin-left: 4px; vertical-align: -3px; pointer-events: auto; border: 0; background: none; box-shadow: none; color: #94a3b8; }
.qci-page [role="button"][aria-label^="Help"]:hover, .qci-page [role="button"][aria-label^="Help"]:focus-visible { color: #a00000; }
.qci-page [role="button"][aria-label^="Help"] svg { width: 12px; height: 12px; stroke-width: 2; }

/* Search suggestions: quotation dropdown jaisa */

'@
$edits += ,@($css, $old, $new)

# --- Edit 10
$old = @'
.qci-menu button { display: block; width: 100%; padding: 7px 10px; text-align: left; font-size: 11px; }
.qci-menu button:hover { background: #fff1f2; }

'@
$new = @'
.qci-menu button { display: block; width: 100%; min-height: 36px; padding: 7px 12px; text-align: left; font-size: 13px; color: #0f172a; }
.qci-menu button:hover { background: #fdf0f0; color: #a00000; }

'@
$edits += ,@($css, $old, $new)

# --- Edit 11
$old = @'
  /* iOS focus zoom se bachne ke liye */
  .qci-page .qci-grid input, .qci-page .qci-grid select, .qci-page .qci-grid textarea, .qci-page .qci-side input, .qci-page .qci-side select, .qci-page .qci-side textarea, .qci-page .qci-control { font-size: 16px; }

'@
$new = @'
  /* iOS focus zoom se bachne ke liye */
  .qci-page .qci-control { font-size: 16px; }

'@
$edits += ,@($css, $old, $new)

# Pehle sab edits memory mein; koi ek bhi match na ho to kuch write nahi hota
foreach ($e in $edits) {
  $rel = $e[0]; $old = $e[1].Replace("`r`n", "`n"); $new = $e[2].Replace("`r`n", "`n")
  $first = $text[$rel].IndexOf($old, [System.StringComparison]::Ordinal)
  if ($first -lt 0 -or $first -ne $text[$rel].LastIndexOf($old, [System.StringComparison]::Ordinal)) {
    Stop-Patch "Code expected se different hai: $rel"
  }
  $text[$rel] = $text[$rel].Remove($first, $old.Length).Insert($first, $new)
}

$fieldsCode = @'
import React from "react";
import { Search } from "lucide-react";
import { AnimatedSelect } from "../quotations/design/AnimatedSelect";
import { QDatePicker } from "../quotations/design/QDatePicker";
import { QFieldShell, QInput, QTextArea } from "../quotations/design/QField";
import { TextGenerateEffect } from "../ui/text-generate-effect";
import { FieldHelpHover } from "../ui/FieldHelpHover";

/* Quality Inspection fields, built from the Create Quotation field components. */

type Common = {
  label: string;
  help?: string;
  dataTutorial?: string;
  /** Kept so the existing form markup stays unchanged. */
  compact?: boolean;
};

const fieldId = (label: string) => `qc-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

const labelWithHelp = (label: string, help?: string) => (
  <>
    <TextGenerateEffect as="span" staggerDuration={0.05} transition={{ duration: 0.4 }}>
      {label}
    </TextGenerateEffect>
    {help ? <FieldHelpHover text={help} label={label} /> : null}
  </>
);

type FormInputProps = Common &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "size" | "prefix"> & {
    error?: string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  };

export const FormInput: React.FC<FormInputProps> = ({
  label, help, dataTutorial, compact: _compact, error, required, type, value, placeholder, onChange, ...rest
}) => (
  <div data-tutorial={dataTutorial}>
    {type === "date" ? (
      <QDatePicker
        label={label}
        labelExtra={help ? <FieldHelpHover text={help} label={label} /> : null}
        required={required}
        value={String(value ?? "")}
        onChange={(iso) => onChange({ target: { value: iso } } as React.ChangeEvent<HTMLInputElement>)}
      />
    ) : (
      <QInput
        {...(rest as object)}
        id={fieldId(label)}
        label={labelWithHelp(label, help)}
        required={required}
        aria-required={required}
        type={type}
        value={value as string}
        placeholder={placeholder}
        suffix={placeholder?.startsWith("Search") ? <Search className="qci-search-icon" aria-hidden /> : undefined}
        error={error}
        onChange={(v) => onChange({ target: { value: v } } as React.ChangeEvent<HTMLInputElement>)}
        {...({ required } as object)}
      />
    )}
  </div>
);

type FormSelectProps = Common & {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
};

export const FormSelect: React.FC<FormSelectProps> = ({
  label, help, dataTutorial, value, onChange, options, placeholder,
}) => (
  <div data-tutorial={dataTutorial}>
    <QFieldShell label={labelWithHelp(label, help)}>
      <AnimatedSelect
        ariaLabel={label}
        value={value || undefined}
        valueLabel={value || undefined}
        options={options.map((o) => ({ value: o, label: o }))}
        placeholder={placeholder ?? "Select"}
        onChange={(v) => onChange(v)}
        onClear={placeholder && value ? () => onChange("") : undefined}
      />
    </QFieldShell>
  </div>
);

type FormTextareaProps = Common & {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
};

export const FormTextarea: React.FC<FormTextareaProps> = ({
  label, help, dataTutorial, value, onChange, placeholder,
}) => (
  <div data-tutorial={dataTutorial}>
    <QTextArea
      id={fieldId(label)}
      label={labelWithHelp(label, help)}
      value={value}
      placeholder={placeholder}
      onChange={(v) => onChange({ target: { value: v } } as React.ChangeEvent<HTMLTextAreaElement>)}
    />
  </div>
);

'@

$backup = Join-Path $root (".patch-backup\change5-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
foreach ($rel in $targets) {
  Copy-Item -LiteralPath (Join-Path $root $rel) -Destination $backup
  $out = $text[$rel]
  if ($crlf[$rel]) { $out = $out.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText((Join-Path $root $rel), $out, $utf8)
  Write-Host "Updated: $rel" -ForegroundColor Green
}
[System.IO.File]::WriteAllText((Join-Path $root $fields), $fieldsCode.Replace("`r`n", "`n"), $utf8)
Write-Host "Created: $fields" -ForegroundColor Green
Write-Host "Done. Backup: $backup"