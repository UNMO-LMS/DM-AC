# change68.ps1 - Job Details STEP 9: Ant Design tabs + buttons, KPI card height, timeline scroll
# change67 ke baad. File ASCII hai. Sirf frontend UI.
# Code2 folder se:  .\change68.ps1        Wapis:  .\change68.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$files = @{
  'JobDetail.tsx' = 'frontend\src\pages\jobs\JobDetail.tsx'
  'index.css'     = 'frontend\src\index.css'
}
$bak = Join-Path $root '.change-backups\change68'
if ($Undo) {
  if (-not (Test-Path $bak)) { throw "Backup nahi mila." }
  foreach ($k in $files.Keys) { Copy-Item (Join-Path $bak $k) (Join-Path $root $files[$k]) -Force }
  Remove-Item $bak -Recurse -Force; Write-Host "change68 undo ho gaya."; return
}
$raw = @{}; $txt = @{}
foreach ($k in $files.Keys) {
  $raw[$k] = [System.IO.File]::ReadAllText((Join-Path $root $files[$k]), $utf8)
  $txt[$k] = $raw[$k].Replace("`r`n", "`n")
}
$d = $txt['JobDetail.tsx']
if ($d.Contains('<AntTabs')) { Write-Host "[skip] already applied"; return }

function At([string]$t, [string]$m, [int]$from = 0) {
  $i = $t.IndexOf($m, $from, [System.StringComparison]::Ordinal)
  if ($i -lt 0) { throw "Code match nahi hua: $m . Kuch nahi likha." }
  $i
}

# 1) tab bar -> Ant Design Tabs (same ids, same setTab)
$s = At $d '<div className="job-tabs-bar '
$e = At $d '<div key={activeTab}' $s
$tabs = @'
<AntTabs
              className="job-ant-tabs"
              activeKey={activeTab}
              onChange={(key) => setTab(key as JobTab)}
              items={visibleTabs.map((tab) => ({ key: tab.id, label: tab.label }))}
            />

            
'@.Replace("`r`n", "`n")
$d = $d.Remove($s, $e - $s).Insert($s, $tabs)

# 2) GRN Details + Component Condition -> Ant Design Button
$count = 0
while (($c = $d.IndexOf('className="job-detail-btn-grn"', [System.StringComparison]::Ordinal)) -ge 0) {
  $open = $d.LastIndexOf('<button', $c, [System.StringComparison]::Ordinal)
  $close = At $d '</button>' $c
  if ($open -lt 0) { throw "Button match nahi hua. Kuch nahi likha." }
  $inner = $d.Substring($open, $close - $open).Replace('<button', '<AntButton').Replace('type="button"', 'htmlType="button" shape="round"').Replace('className="job-detail-btn-grn"', 'className="job-action-btn"')
  $inner = [regex]::Replace($inner, '\s*<img [^>]*/>', '')
  $d = $d.Remove($open, $close + '</button>'.Length - $open).Insert($open, $inner + '</AntButton>')
  $count++
}
if ($count -eq 0) { throw "Action buttons nahi mile. Kuch nahi likha." }
# icon import ab use nahi hota
$d = [regex]::Replace($d, 'import jobGrnDetailsIcon from [^\n]*\n', '')
$d = "import { Button as AntButton, Tabs as AntTabs } from `"antd`";`n" + $d

$css = $txt['index.css'].TrimEnd("`n") + "`n`n" + @'
/* change68: compact KPI cards, action buttons, tabs, timeline without scroll */
.job-detail-page .job-kpi-card.ant-card { min-height: 0 !important; padding: 0 !important; }
.job-detail-page .job-kpi-card .ant-card-body { padding: 12px 14px !important; }
.job-detail-page .job-kpi-card-value { margin: 4px 0 !important; }
.job-detail-page .job-actions-row button { height: 32px !important; min-height: 0 !important; padding: 0 16px !important; border-radius: 999px !important; font-size: 13px !important; font-weight: 500 !important; }
.job-detail-page .job-action-btn:hover { color: #a00000 !important; border-color: #a00000 !important; }
.job-detail-page .job-ant-tabs .ant-tabs-nav-list { margin-left: auto; }
.job-detail-page .job-ant-tabs .ant-tabs-ink-bar { background: #a00000; }
.job-detail-page .job-ant-tabs .ant-tabs-tab:hover, .job-detail-page .job-ant-tabs .ant-tabs-tab-active .ant-tabs-tab-btn { color: #a00000 !important; }
.job-detail-page .job-right-card .overflow-x-auto > .min-w-\[720px\] { min-width: 0; }
.job-detail-page .job-right-card .overflow-x-auto > .min-w-\[720px\] > .flex-1 { min-width: 0; }
'@.Replace("`r`n", "`n") + "`n"

$out = @{ 'JobDetail.tsx' = $d; 'index.css' = $css }
New-Item -ItemType Directory -Path $bak -Force | Out-Null
foreach ($f in $files.Keys) {
  $path = Join-Path $root $files[$f]
  Copy-Item $path (Join-Path $bak $f)
  $v = $out[$f]; if ($raw[$f].Contains("`r`n")) { $v = $v.Replace("`n", "`r`n") }
  [System.IO.File]::WriteAllText($path, $v, $utf8)
}
Write-Host "change68 apply ho gaya. Browser refresh karo."