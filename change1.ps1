# change2.ps1 - red * on required Quotation inputs. Frontend UI only.
# Run from the project folder (Code2). Creates no backups. Safe to run again.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$src = Join-Path (Get-Location).Path 'frontend/src'
if (-not (Test-Path $src)) { throw "frontend/src not found - run this from the Code2 folder" }
$files = @{}
$crlf = @{}

function Get-Code([string]$rel) {
    if (-not $files.ContainsKey($rel)) {
        $raw = [IO.File]::ReadAllText((Join-Path $src $rel), $utf8)
        $crlf[$rel] = $raw.Contains("`r`n")
        $files[$rel] = $raw.Replace("`r`n", "`n")
    }
    return $files[$rel]
}

function Edit-Code([string]$rel, [string]$old, [string]$new) {
    $code = Get-Code $rel
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $count = ($code.Split([string[]]@($old), [StringSplitOptions]::None)).Count - 1
    if ($count -ne 1) { throw "$rel : expected 1 match, found $count for: $old  (no file was changed)" }
    $files[$rel] = $code.Replace($old, $new)
}

if ((Get-Code 'components/quotations/QuotationDetailsCard.tsx').Contains('showRequired')) {
    Write-Host 'Already applied, nothing to do.' -ForegroundColor Yellow
    return
}

# ---------- Module 1 - fields ----------
Edit-Code 'components/quotations/design/CustomerSearchField.tsx' (@'
  hasError?: boolean;
'@ + "`n") (@'
  hasError?: boolean;
  required?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/design/CustomerSearchField.tsx' (@'
  hasError = false,
'@ + "`n") (@'
  hasError = false,
  required,
'@ + "`n")
Edit-Code 'components/quotations/design/CustomerSearchField.tsx' (@'
      label="Customer"
'@ + "`n") (@'
      label="Customer"
      required={required}
'@ + "`n")
Edit-Code 'components/quotations/QuotationFieldSelect.tsx' (@'
  clearable?: boolean;
'@ + "`n") (@'
  clearable?: boolean;
  required?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/QuotationFieldSelect.tsx' (@'
error: _error, clearable
'@) (@'
error: _error, required: _required, clearable
'@)
Edit-Code 'components/quotations/design/QuotationAntSelect.tsx' (@'
  shimmerOnOpenMs?: number;
  error?: string;
'@ + "`n") (@'
  shimmerOnOpenMs?: number;
  error?: string;
  required?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/design/QuotationAntSelect.tsx' (@'
  shimmerOnOpenMs = 0,
'@ + "`n") (@'
  shimmerOnOpenMs = 0,
  required,
'@ + "`n")
Edit-Code 'components/quotations/design/QuotationAntSelect.tsx' (@'
<QFieldShell label={label} 
'@) (@'
<QFieldShell label={label} required={required} 
'@)
Write-Host 'OK  Module 1 - fields' -ForegroundColor Green

# ---------- Module 2 - Details card ----------
Edit-Code 'components/quotations/QuotationDetailsCard.tsx' (@'
  onShippedStatusChange?: (val: string) => void;
'@ + "`n") (@'
  onShippedStatusChange?: (val: string) => void;
  /** Show the red * on fields this form requires. */
  showRequired?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/QuotationDetailsCard.tsx' (@'
  onShippedStatusChange,
'@ + "`n") (@'
  onShippedStatusChange,
  showRequired = false,
'@ + "`n")
Edit-Code 'components/quotations/QuotationDetailsCard.tsx' (@'
                  <CustomerSearchField
'@ + "`n") (@'
                  <CustomerSearchField
                    required={showRequired}
'@ + "`n")
Edit-Code 'components/quotations/QuotationDetailsCard.tsx' (@'
                    label="Point Of Contact"
                    clearable
'@ + "`n") (@'
                    label="Point Of Contact"
                    clearable
                    required={showRequired}
'@ + "`n")
Edit-Code 'components/quotations/QuotationDetailsCard.tsx' (@'
                    label="Point Of Contact"
                    value={pointOfContact}
'@ + "`n") (@'
                    label="Point Of Contact"
                    value={pointOfContact}
                    required={showRequired && pocList.length > 0}
'@ + "`n")
Edit-Code 'components/quotations/QuotationDetailsCard.tsx' (@'
                    label="Customer Tier"
'@ + "`n") (@'
                    label="Customer Tier"
                    required={showRequired}
'@ + "`n")
Write-Host 'OK  Module 2 - Details card' -ForegroundColor Green

# ---------- Module 3 - Billing Info ----------
Edit-Code 'components/quotations/QuotationBillingInfoCard.tsx' (@'
  showRfq?: boolean;
'@ + "`n") (@'
  showRfq?: boolean;
  showRequired?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/QuotationBillingInfoCard.tsx' (@'
  showRfq = true,
'@ + "`n") (@'
  showRfq = true,
  showRequired = false,
'@ + "`n")
Edit-Code 'components/quotations/QuotationBillingInfoCard.tsx' (@'
                label="Payment Terms"
'@ + "`n") (@'
                label="Payment Terms"
                required={showRequired}
'@ + "`n")
Edit-Code 'components/quotations/QuotationBillingInfoCard.tsx' (@'
                label="Billing Address"
'@ + "`n") (@'
                label="Billing Address"
                required={showRequired}
'@ + "`n")
Edit-Code 'components/quotations/QuotationBillingInfoCard.tsx' (@'
                  label="RFQ"
'@ + "`n") (@'
                  label="RFQ"
                  required={showRequired}
'@ + "`n")
Edit-Code 'components/quotations/QuotationBillingInfoCard.tsx' (@'
                  label="Shipping Method"
'@ + "`n") (@'
                  label="Shipping Method"
                  required={showRequired}
'@ + "`n")
Write-Host 'OK  Module 3 - Billing Info' -ForegroundColor Green

# ---------- Module 4 - Deliverables Timeline ----------
Edit-Code 'components/quotations/QuotationDeliverablesTimelineCard.tsx' (@'
                  label="Issue Date"
'@ + "`n") (@'
                  label="Issue Date"
                  required
'@ + "`n")
Edit-Code 'components/quotations/QuotationDeliverablesTimelineCard.tsx' (@'
                  label="Expiry Date"
'@ + "`n") (@'
                  label="Expiry Date"
                  required
'@ + "`n")
Edit-Code 'components/quotations/QuotationDeliverablesTimelineCard.tsx' (@'
                  label="Low Priority Date"
'@ + "`n") (@'
                  label="Low Priority Date"
                  required
'@ + "`n")
Edit-Code 'components/quotations/QuotationDeliverablesTimelineCard.tsx' (@'
                  label="Moderate Priority Date"
'@ + "`n") (@'
                  label="Moderate Priority Date"
                  required
'@ + "`n")
Edit-Code 'components/quotations/QuotationDeliverablesTimelineCard.tsx' (@'
                label="High Priority Date"
'@ + "`n") (@'
                label="High Priority Date"
                required
'@ + "`n")
Write-Host 'OK  Module 4 - Deliverables Timeline' -ForegroundColor Green

# ---------- Module 5 - Attachments and Internal Note ----------
Edit-Code 'components/quotations/QuotationFileAttachmentsCard.tsx' (@'
  onFilesChange: (files: QuotationFileItem[]) => void;
'@ + "`n") (@'
  onFilesChange: (files: QuotationFileItem[]) => void;
  required?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/QuotationFileAttachmentsCard.tsx' (@'
  onFilesChange,
'@ + "`n") (@'
  onFilesChange,
  required = false,
'@ + "`n")
Edit-Code 'components/quotations/QuotationFileAttachmentsCard.tsx' (@'
          File Attachments
          {hasMissing ?
'@) (@'
          File Attachments
          {required ? <span className="text-red-500"> *</span> : null}
          {hasMissing ?
'@)
Edit-Code 'components/quotations/QuotationInternalNoteCard.tsx' (@'
  emphasizeMissing?: boolean;
'@ + "`n") (@'
  emphasizeMissing?: boolean;
  required?: boolean;
'@ + "`n")
Edit-Code 'components/quotations/QuotationInternalNoteCard.tsx' (@'
  onNoteChange,
'@ + "`n") (@'
  onNoteChange,
  required = false,
'@ + "`n")
Edit-Code 'components/quotations/QuotationInternalNoteCard.tsx' (@'
          Internal Note
          {hasMissing ?
'@) (@'
          Internal Note
          {required ? <span className="text-red-500"> *</span> : null}
          {hasMissing ?
'@)
Write-Host 'OK  Module 5 - Attachments and Internal Note' -ForegroundColor Green

# ---------- Module 6 - Quotation form ----------
Edit-Code 'pages/quotations/QuotationForm.tsx' (@'
<QuotationDetailsCard
                      customer={customer}
'@) (@'
<QuotationDetailsCard
                      customer={customer}
                      showRequired
'@)
Edit-Code 'pages/quotations/QuotationForm.tsx' (@'
<QuotationBillingInfoCard
                          paymentTerms={paymentTerms}
'@) (@'
<QuotationBillingInfoCard
                          paymentTerms={paymentTerms}
                          showRequired
'@)
Edit-Code 'pages/quotations/QuotationForm.tsx' (@'
<QuotationFileAttachmentsCard
                          files={files as any}
'@) (@'
<QuotationFileAttachmentsCard
                          files={files as any}
                          required
'@)
Edit-Code 'pages/quotations/QuotationForm.tsx' (@'
<QuotationInternalNoteCard
                          note={notes}
'@) (@'
<QuotationInternalNoteCard
                          note={notes}
                          required
'@)
Write-Host 'OK  Module 6 - Quotation form' -ForegroundColor Green

# Write only after every edit matched
foreach ($rel in @($files.Keys)) {
    $code = $files[$rel]
    if ($crlf[$rel]) { $code = $code.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $src $rel), $code, $utf8)
}
Write-Host 'Done. Required fields now show *.' -ForegroundColor Cyan