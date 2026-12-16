# change72.ps1 - Attachments, Chats, Certificates, 3D, Timeline tabs on Ant Design (frontend only)
# Code2 folder se:  .\change72.ps1        Wapis:  .\change72.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$detail = 'frontend\src\components\jobs\detail'
$cssPath = Join-Path $root 'frontend\src\index.css'
$bak = Join-Path $root '.change-backups\change72'
$names = @('JobChatsTab.tsx', 'JobAttachmentsTab.tsx', 'JobCertificatesTab.tsx', 'JobCadTab.tsx', 'JobTimelineTab.tsx')
if ($Undo) {
  if (-not (Test-Path $bak)) { throw "Backup nahi mila." }
  foreach ($n in $names) { Copy-Item (Join-Path $bak $n) (Join-Path $root "$detail\$n") -Force }
  Copy-Item (Join-Path $bak 'index.css') $cssPath -Force
  Remove-Item $bak -Recurse -Force
  Write-Host "change72 undo ho gaya."
  return
}
if (-not (Test-Path (Join-Path $root "$detail\JobChatsTab.tsx")) -or -not (Test-Path $cssPath)) { throw "File nahi mili. Code2 folder se chalao." }
$rawCss = [System.IO.File]::ReadAllText($cssPath, $utf8)
if ($rawCss.Contains('/* change72:')) { Write-Host "[skip] already applied"; return }
$sha = [System.Security.Cryptography.SHA256]::Create()

$files = @(
  @{ Name='JobChatsTab.tsx'; Hash='febccf77544610608dff31bc4fc748ee7b205a06cfa4aa0f7c0133ee12b8e128'; Hunks=@(
    @{ At=1; Del=0; Ins=1; Text=@'
import { Tag } from "antd";
'@ },
    @{ At=18; Del=1; Ins=1; Text=@'
            <Tag>{op.display_status || op.scheduling_status || op.status || "Pending"}</Tag>
'@ }
  ) },
  @{ Name='JobAttachmentsTab.tsx'; Hash='f82dedffada28666527fff4e0760974442737bfa1d4f0d67334b76a6a57dd83e'; Hunks=@(
    @{ At=6; Del=1; Ins=0; Text=@'

'@ },
    @{ At=12; Del=0; Ins=1; Text=@'
import { Button, ConfigProvider, Empty, Space, Spin, Tag } from "antd";
'@ },
    @{ At=176; Del=1; Ins=1; Text=@'
        <Spin size="large" />
'@ },
    @{ At=190; Del=8; Ins=2; Text=@'
        <div className="job-att-empty rounded-[12px] border border-dashed border-[#e8e8ea] bg-[#fafafa] px-6 py-16">
          <Empty description="No attachments yet. This make line has no documents, drawings, or 3D models linked from the catalog item." />
'@ },
    @{ At=204; Del=0; Ins=1; Text=@'
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
'@ },
    @{ At=215; Del=3; Ins=5; Text=@'
              <Space.Compact>
                <Button
                  htmlType="button"
                  title="Zoom out"
                  icon={<ZoomOut className="w-4 h-4" />}
'@ },
    @{ At=219; Del=11; Ins=2; Text=@'
                />
                <Button htmlType="button" title="Reset zoom" onClick={() => setZoom(1)}>
'@ },
    @{ At=231; Del=3; Ins=5; Text=@'
                </Button>
                <Button
                  htmlType="button"
                  title="Zoom in"
                  icon={<ZoomIn className="w-4 h-4" />}
'@ },
    @{ At=235; Del=6; Ins=2; Text=@'
                />
              </Space.Compact>
'@ },
    @{ At=243; Del=2; Ins=5; Text=@'
              <Button
                htmlType="button"
                type="primary"
                icon={<Star className="w-3.5 h-3.5" />}
                loading={savingPrimary}
'@ },
    @{ At=247; Del=1; Ins=0; Text=@'

'@ },
    @{ At=249; Del=1; Ins=0; Text=@'

'@ },
    @{ At=251; Del=1; Ins=1; Text=@'
              </Button>
'@ },
    @{ At=253; Del=2; Ins=1; Text=@'
              <Tag color="red" icon={<Star className="w-3 h-3 fill-current inline mr-1" />}>
'@ },
    @{ At=256; Del=1; Ins=1; Text=@'
              </Tag>
'@ },
    @{ At=299; Del=6; Ins=1; Text=@'
                <Button type="primary" href={active.url} target="_blank" rel="noopener noreferrer">
'@ },
    @{ At=306; Del=1; Ins=1; Text=@'
                </Button>
'@ },
    @{ At=311; Del=3; Ins=6; Text=@'
          <Space.Compact>
            <Button
              htmlType="button"
              size="small"
              title="Previous file"
              icon={<ChevronLeft className="w-4 h-4" />}
'@ },
    @{ At=316; Del=6; Ins=2; Text=@'
            />
            <Button size="small" htmlType="button" className="tabular-nums pointer-events-none" tabIndex={-1}>
'@ },
    @{ At=323; Del=3; Ins=6; Text=@'
            </Button>
            <Button
              htmlType="button"
              size="small"
              title="Next file"
              icon={<ChevronRight className="w-4 h-4" />}
'@ },
    @{ At=328; Del=6; Ins=2; Text=@'
            />
          </Space.Compact>
'@ },
    @{ At=335; Del=2; Ins=5; Text=@'
          <Button
            htmlType="button"
            size="small"
            title="Download / open file"
            icon={<Download className="w-4 h-4" />}
'@ },
    @{ At=339; Del=5; Ins=1; Text=@'
          />
'@ },
    @{ At=402; Del=0; Ins=1; Text=@'
    </ConfigProvider>
'@ }
  ) },
  @{ Name='JobCertificatesTab.tsx'; Hash='8e1804edb4574fde7ac3cd3744838abdcd8ab9b56214dee7aec0e387bccf1f3e'; Hunks=@(
    @{ At=1; Del=1; Ins=2; Text=@'
import { UploadCloud, X, FileText, Search } from "lucide-react";
import { Button, ConfigProvider, Empty, Input, Spin, Tag } from "antd";
'@ },
    @{ At=89; Del=1; Ins=1; Text=@'
        <Spin size="large" />
'@ },
    @{ At=95; Del=0; Ins=1; Text=@'
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
'@ },
    @{ At=101; Del=1; Ins=4; Text=@'
        <Button
          htmlType="button"
          type="primary"
          icon={<UploadCloud className="w-4 h-4" />}
'@ },
    @{ At=103; Del=1; Ins=0; Text=@'

'@ },
    @{ At=105; Del=1; Ins=0; Text=@'

'@ },
    @{ At=107; Del=1; Ins=1; Text=@'
        </Button>
'@ },
    @{ At=118; Del=1; Ins=6; Text=@'
            <Button
              htmlType="button"
              type="primary"
              icon={<UploadCloud className="w-4 h-4" />}
              loading={isUploading}
              disabled={isUploading || !files.length}
'@ },
    @{ At=120; Del=2; Ins=0; Text=@'

'@ },
    @{ At=123; Del=1; Ins=0; Text=@'

'@ },
    @{ At=125; Del=1; Ins=1; Text=@'
            </Button>
'@ },
    @{ At=130; Del=10; Ins=7; Text=@'
      <Input
        allowClear
        prefix={<Search className="w-4 h-4 text-gray-400" />}
        placeholder="Search certificates..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />
'@ },
    @{ At=142; Del=6; Ins=2; Text=@'
        <div className="border border-gray-100 rounded-[12px] p-10">
          <Empty description="No certificates found. Upload Material Test Reports, Certificates of Conformance, or other quality documentation." />
'@ },
    @{ At=158; Del=1; Ins=8; Text=@'
                <Button
                  htmlType="button"
                  type="text"
                  size="small"
                  danger
                  aria-label="Delete certificate"
                  title="Delete certificate"
                  icon={<X className="w-4 h-4" />}
'@ },
    @{ At=160; Del=4; Ins=2; Text=@'
                  className="!absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100 z-10"
                />
'@ },
    @{ At=179; Del=1; Ins=1; Text=@'
                      <Tag className="uppercase">{cert.type || "DOC"}</Tag>
'@ },
    @{ At=203; Del=0; Ins=1; Text=@'
    </ConfigProvider>
'@ }
  ) },
  @{ Name='JobCadTab.tsx'; Hash='199e39d363b7a45a5f9f9317d6d3d8e1217a2dfe0501e9fac14d05bec25f6d14'; Hunks=@(
    @{ At=1; Del=1; Ins=2; Text=@'
import { Box, Eye, Upload } from "lucide-react";
import { Button, ConfigProvider, Empty, Spin } from "antd";
'@ },
    @{ At=73; Del=1; Ins=1; Text=@'
        <Spin size="large" />
'@ },
    @{ At=85; Del=4; Ins=2; Text=@'
        <div className="border border-dashed border-gray-200 rounded-[12px] py-16 bg-gray-50">
          <Empty description="No 3D model attached. Upload CAD files from the linked catalog item." />
'@ },
    @{ At=99; Del=1; Ins=1; Text=@'
          <p className="text-sm text-gray-500 mt-1">Product design assets and CAD files. Click a model to view</p>
'@ },
    @{ At=110; Del=7; Ins=9; Text=@'
              <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
                <Button
                  htmlType="button"
                  icon={<Eye className="w-3.5 h-3.5" />}
                  onClick={() => setViewerModel(selectedModel)}
                >
                  Open
                </Button>
              </ConfigProvider>
'@ }
  ) },
  @{ Name='JobTimelineTab.tsx'; Hash='af450c0d008d686e03f4c28e2632cc0943f6b0947733579ab6a343b2e90968a4'; Hunks=@(
    @{ At=12; Del=0; Ins=1; Text=@'
import { Card, ConfigProvider, Steps } from "antd";
'@ },
    @{ At=58; Del=23; Ins=0; Text=@'

'@ },
    @{ At=263; Del=5; Ins=23; Text=@'
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
      <Card
        size="small"
        title={
          <span className="inline-flex items-center gap-2">
            <Map className="w-4 h-4" />
            Production Roadmap
          </span>
        }
      >
        <div className="overflow-x-auto min-w-0 max-w-full py-2">
          <Steps
            className="job-roadmap"
            size="small"
            titlePlacement="vertical"
            responsive={false}
            items={steps.map((step) => ({
              title: step.label,
              content: step.date,
              status: step.state === "done" ? "finish" : step.state === "current" ? "process" : "wait",
              icon: <MilestoneIcon kind={step.kind} className="w-4 h-4" />,
            }))}
          />
'@ },
    @{ At=269; Del=45; Ins=2; Text=@'
      </Card>
    </ConfigProvider>
'@ }
  ) }
)

# Pehle dono files check aur memory mein tayyar, phir likhna
$out = @{}
foreach ($f in $files) {
  $raw = [System.IO.File]::ReadAllText((Join-Path $root "$detail\$($f.Name)"), $utf8)
  $old = $raw.Replace("`r`n", "`n")
  $hash = ([BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($old)))).Replace('-', '').ToLower()
  if ($hash -ne $f.Hash) { throw "Code match nahi hua ($($f.Name)). Kuch nahi likha." }
  $lines = New-Object System.Collections.Generic.List[string]
  $lines.AddRange([string[]]$old.Split([char]10))
  for ($i = $f.Hunks.Count - 1; $i -ge 0; $i--) {
    $h = $f.Hunks[$i]
    $lines.RemoveRange($h.At, $h.Del)
    if ($h.Ins -gt 0) {
      $lines.InsertRange($h.At, [string[]]$h.Text.Replace("`r`n", "`n").Split([char]10))
    }
  }
  $t = [string]::Join("`n", $lines.ToArray())
  if ($raw.Contains("`r`n")) { $t = $t.Replace("`n", "`r`n") }
  $out[$f.Name] = $t
}
$css = @'

/* change72: Attachments, Chats, Certificates, 3D, Timeline tabs */
.job-detail-page .job-chats-ops li { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; border-bottom: 1px solid #f5f5f5; }
.job-detail-page .job-chats-ops .ant-tag { margin: 0; }
.job-detail-page .job-roadmap { min-width: 640px; }

'@
$newCss = $rawCss.Replace("`r`n", "`n").TrimEnd("`n") + "`n" + $css.Replace("`r`n", "`n") + "`n"
if ($rawCss.Contains("`r`n")) { $newCss = $newCss.Replace("`n", "`r`n") }

New-Item -ItemType Directory -Force -Path $bak | Out-Null
foreach ($n in $names) { Copy-Item (Join-Path $root "$detail\$n") (Join-Path $bak $n) -Force }
Copy-Item $cssPath (Join-Path $bak 'index.css') -Force
foreach ($n in $names) { [System.IO.File]::WriteAllText((Join-Path $root "$detail\$n"), $out[$n], $utf8) }
[System.IO.File]::WriteAllText($cssPath, $newCss, $utf8)
Write-Host "[ok] change72 apply ho gaya. npm run dev se check karo."