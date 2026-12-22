# change1.ps1 - Items page ke Details tab ka naya design (Workout Summary card style). Sirf frontend.
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Wapas lene ko:    powershell -ExecutionPolicy Bypass -File .\change1.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { Write-Host 'ERROR: Ye script Code2 folder se chalayein.' -ForegroundColor Red; exit 1 }

$panel  = Join-Path $root 'frontend\src\components\items\ItemDetailPanelV2.tsx'
$card   = Join-Path $root 'frontend\src\components\ui\item-summary-card.tsx'
$backup = Join-Path $root '.detail-card-backup'
$saved  = Join-Path $backup 'ItemDetailPanelV2.tsx'

if ($Undo) {
  if (-not (Test-Path $saved)) { Write-Host 'ERROR: Backup nahi mila.' -ForegroundColor Red; exit 1 }
  Copy-Item $saved $panel -Force
  if (Test-Path $card) { Remove-Item $card -Force }
  Remove-Item $backup -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Green
  exit 0
}

$raw = [IO.File]::ReadAllText($panel)
if ($raw.Contains('ItemSummaryCard')) { Write-Host 'Ye change pehle se laga hua hai.' -ForegroundColor Yellow; exit 0 }
$crlf = $raw.Contains("`r`n")
$text = $raw.Replace("`r`n", "`n")

$old1 = @'
import { StatusBadge } from "../ui/StatusBadge";
'@
$new1 = @'
import { StatusBadge } from "../ui/StatusBadge";
import { ItemSummaryCard } from "../ui/item-summary-card";
'@
$old2 = @'
        {tab === "details" && (
          <div className="space-y-4">
            {catalogV2Chrome ? (
'@
$new2 = @'
        {tab === "details" && (
          <div className="space-y-4">
            {mode === "items-v2" && catalogV2Chrome ? (
              <ItemSummaryCard
                name={panelTitle}
                description={item.itemSubtitle || item.description || ""}
                status={statusLabel}
                unit={item.unit_of_measure || "Pieces"}
                media={
                  itemPreview?.variant === "pdf" ? (
                    <PdfThumbnail url={itemPreview.path} width={96} height={96} fit="cover" className="w-full h-full" />
                  ) : itemPreview?.variant === "image" || item.cadThumbnailUrl ? (
                    <img
                      src={
                        itemPreview?.variant === "image"
                          ? getItemImageSrc(itemPreview.path) || itemPreview.path
                          : item.cadThumbnailUrl || undefined
                      }
                      alt={panelTitle}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-bold text-gray-400">{panelTitle.slice(0, 2).toUpperCase()}</span>
                  )
                }
                stock={{
                  onHand: Number(inventory?.quantityOnHand ?? 0),
                  available: Number(inventory?.quantityAvailable ?? 0),
                  reserved: Number(inventory?.quantityReserved ?? 0),
                  incoming: Number(inventory?.quantityIncoming ?? 0),
                }}
                details={[
                  { icon: <GitBranch size={13} />, label: "Revision", value: String(item.revision || "\u2014") },
                  { icon: <MapPin size={13} />, label: "Location", value: String(item.location || "\u2014") },
                  { icon: <User size={13} />, label: "Vendor", value: String(item.primaryVendorName || item.vendorName || "\u2014") },
                  { icon: <Ruler size={13} />, label: "Unit Type", value: String(item.unit_of_measure || "Pieces") },
                  { icon: <Calendar size={13} />, label: "Created On", value: createdOnLabel },
                  { icon: <CalendarClock size={13} />, label: "Last Updated", value: updatedOnLabel },
                ]}
              />
            ) : catalogV2Chrome ? (
'@

# Step 1: match check (kuch likhne se pehle)
foreach ($pair in @(@($old1, $new1), @($old2, $new2))) {
  $old = $pair[0].Replace("`r`n", "`n"); $new = $pair[1].Replace("`r`n", "`n")
  $i = $text.IndexOf($old, [StringComparison]::Ordinal)
  if ($i -lt 0 -or $text.IndexOf($old, $i + 1, [StringComparison]::Ordinal) -ge 0) {
    Write-Host 'ERROR: ItemDetailPanelV2.tsx match nahi hui. Koi file change nahi hui.' -ForegroundColor Red; exit 1
  }
  $text = $text.Replace($old, $new)
}
if ($crlf) { $text = $text.Replace("`n", "`r`n") }

# Step 2: backup
New-Item -ItemType Directory -Force $backup | Out-Null
Copy-Item $panel $saved -Force

# Step 3: naya card component (components\ui)
$b64 = @'
aW1wb3J0IFJlYWN0IGZyb20gInJlYWN0IjsKaW1wb3J0IHsgbW90aW9uLCB1c2VSZWR1Y2VkTW90aW9uLCB0eXBlIFZhcmlhbnRz
IH0gZnJvbSAiZnJhbWVyLW1vdGlvbiI7CmltcG9ydCB7IEJveGVzLCBDaGVja0NpcmNsZTIsIExvY2ssIFRydWNrIH0gZnJvbSAi
bHVjaWRlLXJlYWN0IjsKCi8qKiBXb3Jrb3V0LXN1bW1hcnkgc3R5bGUgY2FyZCwgYWRhcHRlZCBmb3IgYSBjYXRhbG9nIGl0ZW0u
ICovCmV4cG9ydCBpbnRlcmZhY2UgSXRlbVN1bW1hcnlDYXJkUHJvcHMgewogIG5hbWU6IHN0cmluZzsKICBkZXNjcmlwdGlvbj86
IHN0cmluZzsKICBzdGF0dXM6IHN0cmluZzsKICB1bml0OiBzdHJpbmc7CiAgbWVkaWE6IFJlYWN0LlJlYWN0Tm9kZTsKICBzdG9j
azogeyBvbkhhbmQ6IG51bWJlcjsgYXZhaWxhYmxlOiBudW1iZXI7IHJlc2VydmVkOiBudW1iZXI7IGluY29taW5nOiBudW1iZXIg
fTsKICBkZXRhaWxzOiB7IGljb246IFJlYWN0LlJlYWN0Tm9kZTsgbGFiZWw6IHN0cmluZzsgdmFsdWU6IHN0cmluZyB9W107Cn0K
CmNvbnN0IEVNUFRZID0gIlx1MjAxNCI7Cgpjb25zdCBsaXN0OiBWYXJpYW50cyA9IHsKICBoaWRkZW46IHt9LAogIHZpc2libGU6
IHsgdHJhbnNpdGlvbjogeyBzdGFnZ2VyQ2hpbGRyZW46IDAuMDUsIGRlbGF5Q2hpbGRyZW46IDAuMSB9IH0sCn07Cgpjb25zdCBy
b3c6IFZhcmlhbnRzID0gewogIGhpZGRlbjogeyBvcGFjaXR5OiAwLCB5OiAxMCB9LAogIHZpc2libGU6IHsgb3BhY2l0eTogMSwg
eTogMCwgdHJhbnNpdGlvbjogeyBkdXJhdGlvbjogMC4yNSwgZWFzZTogImVhc2VPdXQiIH0gfSwKfTsKCmV4cG9ydCBjb25zdCBJ
dGVtU3VtbWFyeUNhcmQ6IFJlYWN0LkZDPEl0ZW1TdW1tYXJ5Q2FyZFByb3BzPiA9ICh7CiAgbmFtZSwKICBkZXNjcmlwdGlvbiwK
ICBzdGF0dXMsCiAgdW5pdCwKICBtZWRpYSwKICBzdG9jaywKICBkZXRhaWxzLAp9KSA9PiB7CiAgY29uc3QgcmVkdWNlTW90aW9u
ID0gdXNlUmVkdWNlZE1vdGlvbigpOwogIGNvbnN0IGluaXRpYWwgPSByZWR1Y2VNb3Rpb24gPyAidmlzaWJsZSIgOiAiaGlkZGVu
IjsKICBjb25zdCBhY3RpdmUgPSBzdGF0dXMudG9Mb3dlckNhc2UoKSA9PT0gImFjdGl2ZSI7CgogIGNvbnN0IHN0YXRzID0gWwog
ICAgeyBpY29uOiA8Qm94ZXMgc2l6ZT17MTZ9IC8+LCBsYWJlbDogIk9uIEhhbmQiLCB2YWx1ZTogc3RvY2sub25IYW5kLCB0b25l
OiAiYmctYmx1ZS0xMDAgdGV4dC1ibHVlLTYwMCIgfSwKICAgIHsgaWNvbjogPENoZWNrQ2lyY2xlMiBzaXplPXsxNn0gLz4sIGxh
YmVsOiAiQXZhaWxhYmxlIiwgdmFsdWU6IHN0b2NrLmF2YWlsYWJsZSwgdG9uZTogImJnLWdyZWVuLTEwMCB0ZXh0LWdyZWVuLTYw
MCIgfSwKICAgIHsgaWNvbjogPExvY2sgc2l6ZT17MTZ9IC8+LCBsYWJlbDogIlJlc2VydmVkIiwgdmFsdWU6IHN0b2NrLnJlc2Vy
dmVkLCB0b25lOiAiYmctYW1iZXItMTAwIHRleHQtYW1iZXItNjAwIiB9LAogICAgeyBpY29uOiA8VHJ1Y2sgc2l6ZT17MTZ9IC8+
LCBsYWJlbDogIk9uIE9yZGVyIiwgdmFsdWU6IHN0b2NrLmluY29taW5nLCB0b25lOiAiYmctcHVycGxlLTEwMCB0ZXh0LXB1cnBs
ZS02MDAiIH0sCiAgXTsKCiAgcmV0dXJuICgKICAgIDxtb3Rpb24uZGl2IHZhcmlhbnRzPXtsaXN0fSBpbml0aWFsPXtpbml0aWFs
fSBhbmltYXRlPSJ2aXNpYmxlIiBjbGFzc05hbWU9InNwYWNlLXktNCI+CiAgICAgIDxtb3Rpb24uZGl2IHZhcmlhbnRzPXtyb3d9
IGNsYXNzTmFtZT0iZmxleCBnYXAtMyByb3VuZGVkLTJ4bCBiZy1ncmF5LTUwIHAtMyI+CiAgICAgICAgPGRpdiBjbGFzc05hbWU9
ImgtMjQgdy0yNCBzaHJpbmstMCBvdmVyZmxvdy1oaWRkZW4gcm91bmRlZC14bCBib3JkZXIgYm9yZGVyLWdyYXktMjAwIGJnLXdo
aXRlIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyIj4KICAgICAgICAgIHttZWRpYX0KICAgICAgICA8L2Rpdj4KICAg
ICAgICA8ZGl2IGNsYXNzTmFtZT0ibWluLXctMCBmbGV4LTEiPgogICAgICAgICAgPGRpdiBjbGFzc05hbWU9InRleHQtYmFzZSBm
b250LXNlbWlib2xkIHRleHQtZ3JheS05MDAgYnJlYWstd29yZHMiPntuYW1lfTwvZGl2PgogICAgICAgICAge2Rlc2NyaXB0aW9u
ID8gPHAgY2xhc3NOYW1lPSJ0ZXh0LXhzIHRleHQtZ3JheS01MDAgYnJlYWstd29yZHMiPntkZXNjcmlwdGlvbn08L3A+IDogbnVs
bH0KICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPSJtdC0zIGZsZXggZmxleC13cmFwIGl0ZW1zLWNlbnRlciBnYXAtMiI+CiAgICAg
ICAgICAgIDxzcGFuCiAgICAgICAgICAgICAgY2xhc3NOYW1lPXtgcm91bmRlZC1mdWxsIHB4LTIuNSBweS0xIHRleHQtWzExcHhd
IGZvbnQtc2VtaWJvbGQgJHsKICAgICAgICAgICAgICAgIGFjdGl2ZSA/ICJiZy1ncmVlbi0xMDAgdGV4dC1ncmVlbi03MDAiIDog
ImJnLWdyYXktMjAwIHRleHQtZ3JheS03MDAiCiAgICAgICAgICAgICAgfWB9CiAgICAgICAgICAgID4KICAgICAgICAgICAgICB7
c3RhdHVzfQogICAgICAgICAgICA8L3NwYW4+CiAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT0icm91bmRlZC1mdWxsIGJvcmRl
ciBib3JkZXItZ3JheS0yMDAgYmctd2hpdGUgcHgtMi41IHB5LTEgdGV4dC1bMTFweF0gZm9udC1tZWRpdW0gdGV4dC1ncmF5LTYw
MCI+CiAgICAgICAgICAgICAgVW5pdDoge3VuaXR9CiAgICAgICAgICAgIDwvc3Bhbj4KICAgICAgICAgIDwvZGl2PgogICAgICAg
IDwvZGl2PgogICAgICA8L21vdGlvbi5kaXY+CgogICAgICA8bW90aW9uLnVsIHZhcmlhbnRzPXtsaXN0fSBjbGFzc05hbWU9InNw
YWNlLXktMiI+CiAgICAgICAge3N0YXRzLm1hcCgoc3RhdCkgPT4gKAogICAgICAgICAgPG1vdGlvbi5saQogICAgICAgICAgICBr
ZXk9e3N0YXQubGFiZWx9CiAgICAgICAgICAgIHZhcmlhbnRzPXtyb3d9CiAgICAgICAgICAgIGNsYXNzTmFtZT0iZmxleCBpdGVt
cy1jZW50ZXIganVzdGlmeS1iZXR3ZWVuIHJvdW5kZWQtZnVsbCBiZy1ncmF5LTUwIHB5LTEuNSBwbC0yIHByLTQiCiAgICAgICAg
ICA+CiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPSJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyI+CiAgICAgICAgICAgICAgPHNw
YW4gY2xhc3NOYW1lPXtgZmxleCBoLTggdy04IGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWNlbnRlciByb3VuZGVkLWZ1bGwgJHtzdGF0
LnRvbmV9YH0+e3N0YXQuaWNvbn08L3NwYW4+CiAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPSJ0ZXh0LXNtIGZvbnQtbWVk
aXVtIHRleHQtZ3JheS03MDAiPntzdGF0LmxhYmVsfTwvc3Bhbj4KICAgICAgICAgICAgPC9kaXY+CiAgICAgICAgICAgIDxzcGFu
IGNsYXNzTmFtZT0idGV4dC1iYXNlIGZvbnQtYm9sZCB0ZXh0LWdyYXktOTAwIj4KICAgICAgICAgICAgICB7c3RhdC52YWx1ZS50
b0xvY2FsZVN0cmluZygiZW4tVVMiKX0KICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9Im1sLTEgdGV4dC14cyBmb250LW5v
cm1hbCB0ZXh0LWdyYXktNTAwIj57dW5pdH08L3NwYW4+CiAgICAgICAgICAgIDwvc3Bhbj4KICAgICAgICAgIDwvbW90aW9uLmxp
PgogICAgICAgICkpfQogICAgICA8L21vdGlvbi51bD4KCiAgICAgIDxtb3Rpb24uZGl2IHZhcmlhbnRzPXtyb3d9IGNsYXNzTmFt
ZT0iZ3JpZCBncmlkLWNvbHMtMiBnYXAtMiI+CiAgICAgICAge2RldGFpbHMubWFwKChkKSA9PiAoCiAgICAgICAgICA8ZGl2IGtl
eT17ZC5sYWJlbH0gY2xhc3NOYW1lPSJtaW4tdy0wIHJvdW5kZWQtMnhsIGJvcmRlciBib3JkZXItZ3JheS0xMDAgYmctd2hpdGUg
cC0zIHNoYWRvdy1zbSI+CiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPSJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMS41IHRleHQt
WzExcHhdIGZvbnQtbWVkaXVtIHRleHQtZ3JheS01MDAiPgogICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT0idGV4dC1bI0Ew
MDAwMF0iPntkLmljb259PC9zcGFuPgogICAgICAgICAgICAgIHtkLmxhYmVsfQogICAgICAgICAgICA8L2Rpdj4KICAgICAgICAg
ICAgPGRpdgogICAgICAgICAgICAgIGNsYXNzTmFtZT17YG10LTEgdGV4dC1bMTNweF0gZm9udC1zZW1pYm9sZCBicmVhay13b3Jk
cyAkewogICAgICAgICAgICAgICAgZC52YWx1ZSA9PT0gRU1QVFkgPyAidGV4dC1ncmF5LTMwMCIgOiAidGV4dC1ncmF5LTkwMCIK
ICAgICAgICAgICAgICB9YH0KICAgICAgICAgICAgPgogICAgICAgICAgICAgIHtkLnZhbHVlfQogICAgICAgICAgICA8L2Rpdj4K
ICAgICAgICAgIDwvZGl2PgogICAgICAgICkpfQogICAgICA8L21vdGlvbi5kaXY+CiAgICA8L21vdGlvbi5kaXY+CiAgKTsKfTsK
'@
[IO.File]::WriteAllBytes($card, [Convert]::FromBase64String(($b64 -replace '\s', '')))

# Step 4: Details tab mein card lagana
[IO.File]::WriteAllText($panel, $text, $utf8)
Write-Host 'Done. Dev server refresh karein, item click karke Details tab kholen.' -ForegroundColor Green