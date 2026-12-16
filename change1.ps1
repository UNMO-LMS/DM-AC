# change54.ps1 - Lines without jobs heading alignment + Contract Review card (Ant Design)
#
#   1) "Lines without jobs (N)" ka heading ab Associated Jobs jaisa: same left padding (andar ka double padding
#      hata diya), same typography (16px / bold / 20px line-height), same header spacing.
#   2) Contract Review card: Associated Jobs card jaisa heading + card, rows Ant Design scale par
#      (title 14px, subtitle 12px), status ab Ant Design Tag (Approved = hara, Rejected = laal,
#      Pending = narangi, baqi grey), "Open" / "Create" Ant Design Button, refresh Ant Design icon button,
#      "N Pending" Ant Design Tag. Rows ke andar ke borders kam.
#
# Module wise:
#   MODULE 1  components/salesOrders/SalesOrderContractReviewPanel.tsx : Ant Design Button / Tag, naya markup
#   MODULE 2  index.css                                                 : heading alignment + contract review styling
#
# Sirf frontend. Backend / DB (mariadb, mariadb-data) untouched.
# Run (Code2 folder se):  .\change54.ps1   (dobara run karna safe)
# Phir:  npm run build --workspace=frontend   aur browser ma Ctrl+Shift+R
# Backup: .change-backups\change54\<file>  (na chahiye to:  .\change54.ps1 -NoBackup)
# Is script mein sirf ASCII hai.

param([switch]$NoBackup)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$src  = Join-Path $root 'frontend\src'
if (-not (Test-Path $src)) { throw "Yeh script Code2 folder (jahan 'frontend' hai) se chalao. Abhi: $root" }

$script:t  = ''
$script:ok = $true

function Norm([string]$s) { return $s.Replace("`r`n", "`n").TrimEnd("`n") }

# Exact (literal) replace: Old text file ma bilkul 1 baar milna chahiye
function Apply-Literal {
  param([string]$Name, [string]$Old, [string]$New)
  $o = Norm $Old
  $n = Norm $New
  $i = $script:t.IndexOf($o, [System.StringComparison]::Ordinal)
  if ($i -lt 0) {
    Write-Host "  [FAIL] $Name (nahi mila)"
    $script:ok = $false
    return
  }
  $j = $script:t.IndexOf($o, $i + $o.Length, [System.StringComparison]::Ordinal)
  if ($j -ge 0) {
    Write-Host "  [FAIL] $Name (1 se zyada jagah mila)"
    $script:ok = $false
    return
  }
  $script:t = $script:t.Substring(0, $i) + $n + $script:t.Substring($i + $o.Length)
  Write-Host "  [ok]   $Name"
}

function Patch-File {
  param([string]$Title, [string]$Rel, [string]$Marker, [scriptblock]$Steps)
  Write-Host ""
  Write-Host $Title
  $path = Join-Path $src $Rel
  if (-not (Test-Path $path)) { Write-Host "  [skip] file nahi mili: $Rel"; return }
  $raw  = [System.IO.File]::ReadAllText($path, $utf8)
  $crlf = $raw.Contains("`r`n")
  $script:t = $raw.Replace("`r`n", "`n")
  if ($script:t.Contains($Marker)) { Write-Host "  [skip] already applied"; return }
  $script:ok = $true
  & $Steps
  if (-not $script:ok) { Write-Host "  [ABORT] $Rel ma kuch nahi likha (file pehle se badli hui hai)"; return }
  $out = $script:t
  if ($crlf) { $out = $out.Replace("`n", "`r`n") }
  if (-not $NoBackup) {
    $bakDir = Join-Path $root '.change-backups\change54'
    if (-not (Test-Path $bakDir)) { New-Item -ItemType Directory -Path $bakDir -Force | Out-Null }
    $bak = Join-Path $bakDir ([System.IO.Path]::GetFileName($path))
    if (-not (Test-Path $bak)) { Copy-Item -LiteralPath $path -Destination $bak }
  }
  [System.IO.File]::WriteAllText($path, $out, $utf8)
  Write-Host "  [saved] $Rel"
}





# =====================================================================
# MODULE 1 - SalesOrderContractReviewPanel.tsx (Contract Review card: Ant Design Button / Tag, Associated Jobs jaisa heading)
# =====================================================================

$M1_1_old = @'
import { CollapsiblePanel } from "../forms/CollapsiblePanel";
'@

$M1_1_new = @'
import { CollapsiblePanel } from "../forms/CollapsiblePanel";
import { Button, Tag } from "antd"; /* change54 */

/* change54: compact (card) view ke liye Ant Design status tag */
function contractStatusTag(status: ReturnType<typeof contractReviewLineStatus>) {
  switch (status) {
    case "approved":
      return <Tag color="success" className="m-0">APPROVED</Tag>;
    case "rejected":
      return <Tag color="error" className="m-0">REJECTED</Tag>;
    case "pending":
      return <Tag color="warning" className="m-0">PENDING</Tag>;
    default:
      return <Tag className="m-0">NOT STARTED</Tag>;
  }
}
'@

$M1_2_old = @'
    <div
      id="sosec-contract-review"
      data-tutorial="sosec-contract-review"
      className="w-full rounded-xl border border-[#E5E7EB] bg-white p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[12px] font-semibold text-[#111827] leading-[22px] tracking-[-0.1px] m-0">
            Contract Review
          </h2>
          {pendingCount > 0 ? (
            <span className="inline-flex items-center h-5 px-2 py-1 rounded-full bg-[#EEF0F4] text-[9px] font-medium leading-3 tracking-[0.3px] text-[#4B5563] shrink-0">
              {pendingCount} Pending
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          title="Refresh contract list"
          className="p-1 rounded-lg text-[#4B5563] hover:bg-[#F9FAFB] border border-transparent hover:border-[#E5E7EB] transition-colors shrink-0"
        >
          <RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {loading && lines.length === 0 ? (
        <div className="py-6 flex justify-center items-center">
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#E5E7EB] border-t-[#9E0B14]" />
        </div>
      ) : lines.length === 0 ? (
        <p className="text-[10px] text-[#6B7280] text-center py-4 m-0">No line items for contract review.</p>
      ) : (
        <ul className="flex flex-col gap-3 m-0 p-0 list-none">
          {lines.map((line) => (
            <li
              key={line.key}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-2 pl-3 pr-3 min-h-[47px]"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-[#9E0B14]" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p
                    className="text-[10px] font-semibold text-[#111827] leading-[18px] truncate m-0"
                    title={line.lineTitle}
                  >
                    {line.lineTitle}
                  </p>
                  {line.subtitle ? (
                    <p
                      className="text-[8px] font-normal text-[#6B7280] leading-4 truncate m-0 mt-0.5"
                      title={line.subtitle}
                    >
                      {line.subtitle}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {line.notCreated ? (
                  <span className={`${statusPill} bg-[#EEF0F4] text-[#4B5563]`}>NOT CREATED</span>
                ) : (
                  statusBadge(line.status, true)
                )}

                {line.notCreated ? null : line.contract ? (
                  <a
                    href={`/app/contracts/edit/${line.contract.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 h-[22px] px-3 py-1 rounded-lg border border-[#E5E7EB] bg-white text-[10px] font-semibold leading-[14px] text-[#111827] hover:bg-white/90 transition-colors shrink-0"
                  >
                    <ExternalLink className="w-3 h-3 text-[#6B7280]" />
                    Open
                  </a>
                ) : line.canCreate ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openNewSalesOrderContractReviewTab({
                        salesOrderId,
                        salesOrderItemId: line.itemId,
                        partNo: line.partLabel,
                        customerName,
                        quotationId: linkedQuotationId ?? undefined,
                      });
                    }}
                    className="inline-flex items-center gap-1 h-[22px] px-3 py-1 rounded-lg bg-[#9E0B14] hover:bg-[#8A0A12] text-[10px] font-semibold leading-[14px] tracking-[0.2px] text-white transition-colors shrink-0"
                  >
                    <Plus className="w-3 h-3" strokeWidth={2.5} />
                    Create
                  </button>
                ) : (
                  <span className="text-[8px] text-[#6B7280] px-1">N/A</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
'@

$M1_2_new = @'
    <div
      id="sosec-contract-review"
      data-tutorial="sosec-contract-review"
      className="so-contract-review so-associated-jobs q-quotation-card q-quotation-card--flush"
    >
      <div className="so-associated-jobs__header">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="q-card-title-lg so-associated-jobs__title">Contract Review</h2>
          {pendingCount > 0 ? <Tag className="m-0 shrink-0">{pendingCount} Pending</Tag> : null}
        </div>
        <Button
          type="text"
          size="small"
          onClick={() => void refreshAll()}
          title="Refresh contract list"
          aria-label="Refresh contract list"
          icon={<RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />}
        />
      </div>

      {loading && lines.length === 0 ? (
        <div className="py-6 flex justify-center items-center">
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#E5E7EB] border-t-[#9E0B14]" />
        </div>
      ) : lines.length === 0 ? (
        <p className="so-contract-review__empty">No line items for contract review.</p>
      ) : (
        <ul className="so-contract-review__list">
          {lines.map((line) => (
            <li key={line.key} className="so-contract-review__row">
              <div className="so-contract-review__main">
                <div className="so-contract-review__icon">
                  <FileText className="w-4 h-4 text-[#9E0B14]" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="so-contract-review__title" title={line.lineTitle}>
                    {line.lineTitle}
                  </p>
                  {line.subtitle ? (
                    <p className="so-contract-review__sub" title={line.subtitle}>
                      {line.subtitle}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="so-contract-review__actions">
                {line.notCreated ? <Tag className="m-0">NOT CREATED</Tag> : contractStatusTag(line.status)}

                {line.notCreated ? null : line.contract ? (
                  <Button
                    href={`/app/contracts/edit/${line.contract.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    icon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    Open
                  </Button>
                ) : line.canCreate ? (
                  <Button
                    type="primary"
                    icon={<Plus className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    onClick={(e) => {
                      e.stopPropagation();
                      openNewSalesOrderContractReviewTab({
                        salesOrderId,
                        salesOrderItemId: line.itemId,
                        partNo: line.partLabel,
                        customerName,
                        quotationId: linkedQuotationId ?? undefined,
                      });
                    }}
                  >
                    Create
                  </Button>
                ) : (
                  <span className="so-contract-review__na">N/A</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
'@

Patch-File 'MODULE 1 - SalesOrderContractReviewPanel.tsx (Contract Review card: Ant Design Button / Tag, Associated Jobs jaisa heading)' 'components\salesOrders\SalesOrderContractReviewPanel.tsx' 'change54' {
  Apply-Literal "antd import + status tag helper" $M1_1_old $M1_1_new
  Apply-Literal "compact card markup" $M1_2_old $M1_2_new
}

# =====================================================================
# MODULE 2 - index.css (heading alignment + Contract Review rows)
# =====================================================================

$M2_css = @'
/* change54: Lines without jobs heading = Associated Jobs heading (padding + typography) */
#sales-order-form .so-add-line-jobs__inner{padding: 0;
}
#sales-order-form .so-add-line-jobs__header{min-height: 23px;
  padding-bottom: 10px;
}
#sales-order-form .so-add-line-jobs__title{font-size: 16px;
  font-weight: 700;
  line-height: 20px;
  color: #000000;
}
/* change54: Contract Review card (Associated Jobs card ke saath same look, Ant Design scale) */
#sales-order-form .so-contract-review{margin-top: 12px;
  border-color: #f0f0f0;
}
#sales-order-form .so-contract-review .so-associated-jobs__header{padding-bottom: 10px;
}
#sales-order-form .so-contract-review__list{display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
#sales-order-form .so-contract-review__row{display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  padding: 12px 16px;
  border: 0;
  border-radius: 8px;
  background: #fafafa;
}
#sales-order-form .so-contract-review__main{display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}
#sales-order-form .so-contract-review__icon{display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  border-radius: 8px;
  background: #ffffff;
}
#sales-order-form .so-contract-review__title{margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#sales-order-form .so-contract-review__sub{margin: 0;
  font-size: 12px;
  line-height: 20px;
  color: rgba(0, 0, 0, 0.45);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#sales-order-form .so-contract-review__actions{display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}
#sales-order-form .so-contract-review__na{font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  padding: 0 4px;
}
#sales-order-form .so-contract-review__empty{margin: 0;
  padding: 16px 0;
  text-align: center;
  font-size: 14px;
  color: rgba(0, 0, 0, 0.45);
}
#sales-order-form .so-contract-review .ant-btn{height: 32px;
  font-size: 14px;
  font-weight: 500;
  border-radius: 6px;
  box-shadow: none;
}
#sales-order-form .so-contract-review .ant-btn.ant-btn-sm{height: 24px;
  width: 24px;
  padding: 0;
}
#sales-order-form .so-contract-review .ant-btn-primary:not(:disabled){background: #9e0b14;
  border-color: #9e0b14;
  color: #ffffff;
}
#sales-order-form .so-contract-review .ant-btn-primary:not(:disabled):hover{background: #800000;
  border-color: #800000;
}
#sales-order-form .so-contract-review .ant-tag{font-size: 12px;
  line-height: 20px;
  border-radius: 999px;
  padding: 0 10px;
  font-weight: 500;
}
#sales-order-form .so-contract-review .ant-tag:not(.ant-tag-success):not(.ant-tag-error):not(.ant-tag-warning){border: 0;
  background: rgba(0, 0, 0, 0.04);
  color: rgba(0, 0, 0, 0.65);
}
'@

Patch-File 'MODULE 2 - index.css' 'index.css' 'change54:' {
  $script:t = $script:t.TrimEnd("`n") + "`n`n" + (Norm $M2_css) + "`n"
  Write-Host "  [ok]   css block append"
}

Write-Host ""
Write-Host "change54 done."
Write-Host "Ab: npm run build --workspace=frontend , phir browser ma Ctrl+Shift+R."