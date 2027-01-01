# change4.ps1 - Accounting Integrations: ledger table, top-right actions, icon buttons, Items Linked fix
# Run:  powershell -ExecutionPolicy Bypass -File .\change4.ps1
# Undo: powershell -ExecutionPolicy Bypass -File .\change4.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend/src'
$page  = 'pages/integrations/IntegrationsPage.tsx'
$hook  = 'hooks/useIntegrations.ts'
$shell = 'components/dashboard/ManagementListShell.tsx'
if (-not (Test-Path (Join-Path $src $page))) { throw 'IntegrationsPage.tsx nahi mila. Script ko Code2 folder mein rakho.' }
$bk = Join-Path $root '.patch-backup/integrations'

if ($Undo) {
  if (-not (Test-Path $bk)) { throw 'Koi backup nahi mila.' }
  foreach ($f in $page, $hook, $shell) { Copy-Item (Join-Path $bk (Split-Path $f -Leaf)) (Join-Path $src $f) -Force }
  Remove-Item $bk -Recurse -Force
  Write-Host 'Undo ho gaya.' -ForegroundColor Yellow; return
}

$content = @{}; $crlf = @{}
foreach ($f in $page, $hook, $shell) {
  $raw = [IO.File]::ReadAllText((Join-Path $src $f))
  $crlf[$f] = $raw.Contains("`r`n")
  $content[$f] = $raw.Replace("`r`n", "`n")
}
if ($content[$page].Contains('selectFilter')) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }

function Edit($file, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  $n = ($content[$file].Split([string[]]@($old), [StringSplitOptions]::None)).Count - 1
  if ($n -ne 1) { throw "Anchor $n dafa mila ($file): $old" }
  $content[$file] = $content[$file].Replace($old, $new)
}

# ===== Module 1: data fix (Items Linked) =====
# Backend sab records bhejta hai (map_id, status) - sirf linked rakho aur type/provider add karo.
# Xero ki external list fail ho to bhi local links table mein rahein.
Edit $hook @'
      const rows = (list as any)[entity] ?? [];
      setMappings(rows);
'@ @'
      const rows = ((list as any)[entity] ?? [])
        .filter((r: any) => r.external_id)
        .map((r: any) => ({
          ...r,
          // negative id = purana auto link, is ka mapping record nahi hota
          id: r.map_id ?? r.id ?? -r.mrp_id,
          entity_type: entity.slice(0, -1),
          provider,
        }));
      setMappings(rows);
'@
Edit $hook @'
      if (entity === "items") setExternal(await integrationService.listExternalItems(provider));
'@ @'
      setExternal([]);
      if (entity === "items") setExternal(await integrationService.listExternalItems(provider));
'@
Edit $hook @'
      setMappings([]);
      setExternal([]);
    } finally {
'@ @'
      setExternal([]);
    } finally {
'@
# Local list fail ho (tab switch) to purani rows na dikhen
Edit $hook "      const list = await integrationService.listMappings(provider, entity);" @'
      setMappings([]);
      const list = await integrationService.listMappings(provider, entity);
'@.TrimEnd("`r", "`n")

# ===== Module 2: shell - toolbar row + icon bell (baqi pages par asar nahi) =====
Edit $shell '  headerExtra?: React.ReactNode;' @'
  headerExtra?: React.ReactNode;
  /** Title ke neeche alag controls row; is ke sath top-right actions wrap nahi hote. */
  toolbar?: React.ReactNode;
'@
Edit $shell "  headerExtra,`n  kpiCards," "  headerExtra,`n  toolbar,`n  kpiCards,"
Edit $shell @'
        <div>
          <h1 className="text-[22px]
'@.TrimEnd("`r", "`n") @'
        <div className={toolbar ? "min-w-0 flex-1 basis-[280px]" : undefined}>
          <h1 className="text-[22px]
'@.TrimEnd("`r", "`n")
Edit $shell '<NotificationBellButton />' '<NotificationBellButton className={toolbar ? "[&>button]:border-0 [&>button]:bg-transparent [&>button]:shadow-none" : ""} />'
Edit $shell "      {/* Top Analytics / KPI Section */}" @'
      {toolbar}

      {/* Top Analytics / KPI Section */}
'@.TrimEnd("`r", "`n")

# ===== Module 3: page - filters =====
Edit $page '  const providerStatus = provider ===' @'
  // Card / dropdown se type chuno to wahi tab bhi khule, warna table khali rehta
  const selectFilter = (value: string) => {
    if (value === "item") setEntity("items");
    if (value === "vendor") setEntity("vendors");
    if (value === "customer") setEntity("customers");
    setActiveFilter(value);
  };

  const providerStatus = provider ===
'@.TrimEnd("`r", "`n")
Edit $page 'onClick={() => setEntity(t.key)}' @'
onClick={() => {
              setEntity(t.key);
              setActiveFilter("all");
            }}
'@.TrimEnd("`r", "`n")
Edit $page @'
        onKpiSelect={(id) => {
          if (id === "oauth") return;
          setActiveFilter(id);
        }}
'@ @'
        onKpiSelect={(id) => {
          // External Rows / Realms / OAuth sirf info cards hain
          if (id === "all") setActiveFilter("all");
          if (id === "item") selectFilter("item");
        }}
'@
Edit $page 'onStatusChange={setActiveFilter}' 'onStatusChange={selectFilter}'

# ===== Module 4: page - ledger table =====
Edit $page '        pageSize={12}' "        ledgerStyle"
Edit $page 'header: "MRP Name",
      className' 'header: "MRP Name",
      sortValue: (r) => r.mrp_name || "",
      className'
Edit $page 'header: "MRP Code",
      className' 'header: "MRP Code",
      sortValue: (r) => r.mrp_code || String(r.mrp_id),
      className'
Edit $page 'header: "Type",
      className' 'header: "Type",
      sortValue: (r) => r.entity_type,
      className'
Edit $page 'header: "Linked External",
      className' 'header: "Linked External",
      sortValue: (r) => r.external_name || r.external_id,
      className'
Edit $page 'header: "Provider",
      className' 'header: "Provider",
      sortValue: (r) => r.provider,
      className'
Edit $page '            title="Remove mapping"' @'
            title={r.id > 0 ? "Remove mapping" : "Auto link - remove available nahi"}
            disabled={r.id <= 0}
'@.TrimEnd("`r", "`n")
Edit $page 'hover:bg-red-50 transition-colors cursor-pointer"' 'hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"'

# ===== Module 5: page - top bar =====
Edit $page @'
  const headerControls = (
    <div className="flex flex-wrap items-center gap-2">
'@ @'
  const refreshButton = (
    <button
      type="button"
      onClick={() => refetch()}
      title="Refresh integrations"
      aria-label="Refresh integrations"
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-[#9E0000] cursor-pointer"
    >
      <RefreshCw className="w-4 h-4" />
    </button>
  );

  const toolbarControls = (
    <div className="flex flex-wrap items-center gap-2">
'@
$m = [regex]::Matches($content[$page], '\s*<button\s+type="button"\s+onClick=\{\(\) => refetch\(\)\}\s+title="Refresh integrations"\s+className="inline-flex items-center gap-1\.5[\s\S]*?</button>')
if ($m.Count -ne 1) { throw 'Refresh button anchor nahi mila.' }
$content[$page] = $content[$page].Remove($m[0].Index, $m[0].Length)
Edit $page 'headerExtra={headerControls}' "headerExtra={refreshButton}`n        toolbar={toolbarControls}"

# ===== Sab anchors OK: backup + write =====
New-Item -ItemType Directory -Force $bk | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
foreach ($f in $page, $hook, $shell) {
  Copy-Item (Join-Path $src $f) $bk -Force
  $out = $content[$f]; if ($crlf[$f]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText((Join-Path $src $f), $out, $utf8)
  Write-Host "Updated  $f" -ForegroundColor Green
}
Write-Host "Done. Backup: $bk" -ForegroundColor Green