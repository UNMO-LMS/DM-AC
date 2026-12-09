# change14.ps1  -  Module 1 (Quotations): BILLING ADDRESS ko multi-line "Input Area" banana
#
# Billing Info card ka Billing Address ab textarea ha: 2 line se shuru, likhte hue khud bara hota ha
# (8 line tak, phir scroll), Enter dabane se next line ma jata ha. Baqi fields (Payment Terms, RFQ) jaise thay waise.
#   - Quotation form  : antd Input.TextArea, label andar upar, baqi fields jaisa look + hover + error
#   - Sales Order form: purana legacy box (q-field-box--multiline), jaisa Shipping card ma pehle se ha
#
#  Step 1  design/QField.tsx               QTextArea component add (append)
#  Step 2  design/QuotationTextField.tsx   naya `multiline` prop (6 edits)
#  Step 3  QuotationBillingInfoCard.tsx    Billing Address par `multiline` (1 edit)
#  Step 4  design/input-floating-label.css textarea ka size / label style (append)
#
# FRONTEND ONLY - backend ma kuch change nahi, koi feature nahi hata. Address string hi save hota ha
# (nayi line ke saath), API / database wahi.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change14.ps1
# Safe to run twice. Backups: *.bak-change14
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }
function Backup($p) { $b = "$p.bak-change14"; if ((Test-Path $p) -and -not (Test-Path $b)) { Copy-Item $p $b -Force } }

# pairs = @( @(old, new), ... ) (ek hi pair ho to ,@(old, new) likhna zaroori ha): har old text file ma theek 1 bar milna chahiye, warna kuch likhe bina ruk jata ha
function Apply-Edits($text, $pairs, $name) {
  foreach ($pair in $pairs) {
    if ($pair.Count -ne 2) { throw "${name}: edit pair galat banti ha (script bug) - mujhe batao." }
    $old = (LF $pair[0]).TrimEnd("`n")
    $new = (LF $pair[1]).TrimEnd("`n")
    if ($old.Length -eq 0) { throw "${name}: khali search text (script bug) - mujhe batao." }
    $count = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($count -ne 1) { throw "${name}: expected 1 match, found $count for:`n$old`n(file local change se alag ho gayi - mujhe file bhejo)" }
    $text = $text.Replace($old, $new)
  }
  return $text
}

$qdir    = Join-Path $root "frontend/src/components/quotations"
$dir     = Join-Path $qdir "design"
$qField  = Join-Path $dir "QField.tsx"
$qText   = Join-Path $dir "QuotationTextField.tsx"
$billing = Join-Path $qdir "QuotationBillingInfoCard.tsx"
$css     = Join-Path $dir "input-floating-label.css"

if (-not (Test-Path $dir)) { throw "Code2 folder se chalao (folder nahi mila: $dir)" }

# ================================================================ Step 1) QField.tsx: QTextArea (append)
$areaBlock = @'
type QTextAreaProps = Omit<React.ComponentProps<typeof Input.TextArea>, "onChange" | "status" | "size"> & {
  label: React.ReactNode;
  id: string;
  required?: boolean;
  error?: string;
  hint?: string;
  onChange?: (value: string) => void;
};

/** Multi-line input area: same look as QInput, grows as you type, Enter = new line. */
export const QTextArea: React.FC<QTextAreaProps> = ({ label, id, required, error, hint, onChange, ...rest }) => (
  <QFieldShell id={id} label={label} required={required} error={error} hint={hint} className="q-f--area">
    <Input.TextArea
      {...rest}
      id={id}
      size="large"
      status={error ? "error" : undefined}
      autoSize={{ minRows: 2, maxRows: 8 }}
      onChange={(e) => onChange?.(e.target.value)}
    />
  </QFieldShell>
);
'@
$t = LF (Read-F $qField)
if ($t -notmatch "export const QTextArea") {
  Backup $qField
  Write-F $qField ($t.TrimEnd() + "`n`n" + (LF $areaBlock))
  Write-Host "[1] QField.tsx: QTextArea added" -ForegroundColor Green
} else {
  Write-Host "[1] QField.tsx already updated - skip" -ForegroundColor DarkGray
}

# ================================================================ Step 2) QuotationTextField.tsx: multiline prop
$t = LF (Read-F $qText)
if ($t -notmatch "multiline") {
  $pairs = @(
    @(@'
import { QInput } from "./QField";
'@, @'
import { QInput, QTextArea } from "./QField";
'@),
    @(@'
  error?: string;
};
'@, @'
  error?: string;
  /** Multi-line input area (grows as you type, Enter = new line). */
  multiline?: boolean;
};
'@),
    @(@'
  locked,
  error,
}) => {
'@, @'
  locked,
  error,
  multiline = false,
}) => {
'@),
    @(@'
  if (design) {
    return (
      <QInput
'@, @'
  if (design && multiline) {
    return (
      <QTextArea
        id={id}
        label={label}
        required={required}
        value={value}
        disabled={disabled}
        error={error}
        onChange={onChange}
        autoComplete="off"
      />
    );
  }

  if (design) {
    return (
      <QInput
'@),
    @(@'
className={`q-field-box relative ${getQuotationFieldFillClass(value)} ${
'@, @'
className={`q-field-box${multiline ? " q-field-box--multiline" : ""} relative ${getQuotationFieldFillClass(value)} ${
'@),
    @(@'
        <input
          id={id}
          type={type}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder=" "
          className="w-full q-field-input bg-transparent outline-none"
        />
'@, @'
        {multiline ? (
          <textarea
            id={id}
            rows={2}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder=" "
            className="w-full q-field-input bg-transparent outline-none resize-none"
          />
        ) : (
          <input
            id={id}
            type={type}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder=" "
            className="w-full q-field-input bg-transparent outline-none"
          />
        )}
'@)
  )
  $t = Apply-Edits $t $pairs "QuotationTextField.tsx"
  Backup $qText
  Write-F $qText $t
  Write-Host "[2] QuotationTextField.tsx: multiline prop added (6 edits)" -ForegroundColor Green
} else {
  Write-Host "[2] QuotationTextField.tsx already updated - skip" -ForegroundColor DarkGray
}

# ================================================================ Step 3) QuotationBillingInfoCard.tsx: Billing Address multiline
$t = LF (Read-F $billing)
if ($t -notmatch "multiline") {
  $pairs = @(
    ,@(@'
                id="q-billing-address"
                label="Billing Address"
'@, @'
                id="q-billing-address"
                label="Billing Address"
                multiline
'@)
  )
  $t = Apply-Edits $t $pairs "QuotationBillingInfoCard.tsx"
  Backup $billing
  Write-F $billing $t
  Write-Host "[3] QuotationBillingInfoCard.tsx: Billing Address ab input area" -ForegroundColor Green
} else {
  Write-Host "[3] QuotationBillingInfoCard.tsx already updated - skip" -ForegroundColor DarkGray
}

# ================================================================ Step 4) input-floating-label.css (append)
$cssBlock = @'

/* ===== change14: Billing Address = multi-line input area (grows as you type, Enter = new line) ===== */
#quotation-form#quotation-form .q-f.q-f--area .ant-input {
  height: auto;
  min-height: 58px;
  resize: none;
  overflow-y: auto;
  scrollbar-width: thin;
}

/* label stays pinned inside the box; text scrolling under it is hidden (only matters after 8 lines) */
#quotation-form#quotation-form .q-f.q-f--area .q-f__label {
  top: 1px;
  left: 1px;
  right: 14px;
  padding: 8px 14px 4px;
  border-radius: 9px 9px 0 0;
  background: linear-gradient(#ffffff 75%, rgba(255, 255, 255, 0));
}

#quotation-form#quotation-form .q-f.q-f--area:has(textarea[disabled]) .q-f__label {
  background: linear-gradient(#f5f5f5 75%, rgba(245, 245, 245, 0));
}
'@
$c = Read-F $css
if ($c -notmatch "change14: Billing Address") {
  Backup $css
  Write-F $css ((LF $c).TrimEnd() + "`n" + (LF $cssBlock))
  Write-Host "[4] input-floating-label.css: input area styles added" -ForegroundColor Green
} else {
  Write-Host "[4] input-floating-label.css already updated - skip" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "change14 done. Vite dev server chal raha ho to browser khud refresh ho jata ha (warna .\run-dev.ps1)." -ForegroundColor Cyan
Write-Host "Check: Quotation > Billing Info > Billing Address ma likho, Enter dabao: next line ma jaye ga." -ForegroundColor Cyan