# change6.ps1 - Integrations: sirf table shimmer + har KPI card table update kare (change4 ke baad)
# Run:  powershell -ExecutionPolicy Bypass -File .\change6.ps1
# Undo: powershell -ExecutionPolicy Bypass -File .\change6.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend\src')) { $PSScriptRoot } else { (Get-Location).Path }
$src = Join-Path $root 'frontend/src'
$page  = 'pages/integrations/IntegrationsPage.tsx'
$hook  = 'hooks/useIntegrations.ts'
$shell = 'components/dashboard/ManagementListShell.tsx'
if (-not (Test-Path (Join-Path $src $page))) { throw 'IntegrationsPage.tsx nahi mila. Script ko Code2 folder mein rakho.' }
$bk = Join-Path $root '.patch-backup/integrations-table'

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
if ($content[$page].Contains('tableLoading')) { Write-Host 'Patch pehle se applied hai.' -ForegroundColor Yellow; return }
if (-not $content[$page].Contains('selectFilter')) { throw 'Pehle change4.ps1 chalao.' }

function Edit($file, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  $n = ($content[$file].Split([string[]]@($old), [StringSplitOptions]::None)).Count - 1
  if ($n -ne 1) { throw "Anchor $n dafa mila ($file): $old" }
  $content[$file] = $content[$file].Replace($old, $new)
}

# ===== Module 1: hook - tez tab switch par purana response ignore =====
$start = $content[$hook].IndexOf('  const refetch = useCallback(')
$end = $content[$hook].IndexOf('  useEffect(() => {')
if ($start -lt 0 -or $end -le $start) { throw 'Hook anchor nahi mila.' }
$refetch = @'
  const requestId = useRef(0);

  const refetch = useCallback(async () => {
    const current = ++requestId.current;
    const stale = () => current !== requestId.current;
    setLoading(true);
    setError(null);
    let localLoaded = false;
    try {
      const [qb, xr] = await Promise.all([
        integrationService.quickbooksStatus().catch((e) => ({ ok: false, error: e?.message || "Failed" })),
        integrationService.xeroStatus().catch((e) => ({ ok: false, error: e?.message || "Failed" })),
      ]);
      if (stale()) return;
      setQuickbooksStatus(qb as any);
      setXeroStatus(xr as any);

      const list = await integrationService.listMappings(provider, entity);
      if (stale()) return;
      setMappings(
        ((list as any)[entity] ?? [])
          .filter((r: any) => r.external_id)
          .map((r: any) => ({
            ...r,
            // negative id = purana auto link, is ka mapping record nahi hota
            id: r.map_id ?? r.id ?? -r.mrp_id,
            entity_type: entity.slice(0, -1),
            provider,
          }))
      );
      localLoaded = true;

      setExternal([]);
      const rows =
        entity === "items"
          ? await integrationService.listExternalItems(provider)
          : entity === "vendors"
            ? await integrationService.listExternalVendors(provider)
            : await integrationService.listExternalCustomers(provider);
      if (!stale()) setExternal(rows);
    } catch (err: any) {
      if (stale()) return;
      setError(err?.response?.data?.error || err?.response?.data?.message || err?.message || "Failed to load integrations");
      if (!localLoaded) setMappings([]);
      setExternal([]);
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [provider, entity]);


'@.Replace("`r`n", "`n")
$content[$hook] = $content[$hook].Substring(0, $start) + $refetch + $content[$hook].Substring($end)
Edit $hook 'import { useCallback, useEffect, useState } from "react";' 'import { useCallback, useEffect, useRef, useState } from "react";'

# ===== Module 2: shell - sirf table body mein shimmer =====
Edit $shell '  ledgerStyle?: boolean;' @'
  ledgerStyle?: boolean;
  /** Sirf table rows par shimmer; header aur cards apni jagah rehte hain. */
  tableLoading?: boolean;
'@
Edit $shell '  ledgerStyle = false,' @'
  ledgerStyle = false,
  tableLoading = false,
'@
Edit $shell '              {paginatedRows.length === 0 ? (' @'
              {tableLoading ? (
                Array.from({ length: 8 }, (_, row) => (
                  <tr key={`shimmer-${row}`} aria-hidden>
                    {columns.map((_col, idx) => (
                      <td key={idx} className="px-4 py-3 border-r border-slate-200 last:border-r-0">
                        <div className="ui-shimmer h-5 rounded-md" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : paginatedRows.length === 0 ? (
'@

# ===== Module 3: page - full skeleton sirf pehli dafa =====
Edit $page '  if (loading) {' '  if (loading && !xeroStatus && !quickbooksStatus) {'

# ===== Module 4: page - har card ka apna data =====
Edit $page '  const kpiCards: ManagementKpiCardItem[] = [' @'
  const isInfoView = ["external", "realms", "oauth"].includes(activeFilter);
  const connections: any[] = providerStatus?.connections ?? [];
  const infoRow = (i: number, name: string, code: string, type: string, status: string) =>
    ({
      id: -(i + 1),
      provider,
      entity_type: type,
      mrp_id: 0,
      mrp_name: name,
      mrp_code: code,
      external_id: code,
      external_name: status,
    }) as unknown as MappingRow;

  const infoRows: MappingRow[] =
    activeFilter === "external"
      ? external.map((e, i) => {
          const match = mappings.find((m) => m.external_id === e.id);
          return infoRow(i, e.name, e.code || e.id, `external ${entity.slice(0, -1)}`, match ? `Linked to ${match.mrp_name}` : "Not linked");
        })
      : connections.map((c, i) => {
          const failure = c.lastAuthFailure;
          const issue = typeof failure === "string" ? failure : failure?.reason;
          const status =
            activeFilter === "oauth"
              ? `${oauthLive ? "Live" : "Offline"}${issue ? ` - last issue: ${issue}` : ""}`
              : c.hasRefreshToken ? "Refresh token saved" : "Reconnect needed";
          return infoRow(i, c.tenantName || c.companyName || "-", c.tenantId || c.realmId, provider === "xero" ? "tenant" : "company", status);
        });

  const kpiCards: ManagementKpiCardItem[] = [
'@.TrimEnd("`r", "`n")
Edit $page @'
      id: "vendor",
      label: "External Rows",
'@ @'
      id: "external",
      label: "External Rows",
'@
Edit $page @'
      id: "customer",
      label: "Connected Realms",
'@ @'
      id: "realms",
      label: "Connected Realms",
'@
Edit $page @'
          // External Rows / Realms / OAuth sirf info cards hain
          if (id === "all") setActiveFilter("all");
          if (id === "item") selectFilter("item");
'@ @'
          if (id === "item") selectFilter("item");
          else setActiveFilter(id);
'@

Edit $page '  const subtitleParts: string[] = [];' @'
  const infoColumns: ManagementTableColumn<MappingRow>[] = [
    { header: "Name", className: "min-w-[200px]", sortValue: (r) => r.mrp_name || "", cell: (r) => <span className="font-semibold text-[#111827]">{r.mrp_name}</span> },
    { header: "ID / Code", sortValue: (r) => r.mrp_code || "", cell: (r) => <span className="font-semibold text-[#9E0000] break-all">{r.mrp_code}</span> },
    { header: "Type", sortValue: (r) => r.entity_type, cell: (r) => <span className="capitalize">{r.entity_type}</span> },
    { header: "Status", sortValue: (r) => r.external_name || "", cell: (r) => r.external_name },
    { header: "Provider", sortValue: (r) => r.provider, cell: (r) => <span className="uppercase">{r.provider}</span> },
  ];

  const subtitleParts: string[] = [];
'@.TrimEnd("`r", "`n")

Edit $page '        statusOptions={STATUS_OPTIONS}' @'
        statusOptions={
          isInfoView
            ? [...STATUS_OPTIONS, { value: activeFilter, label: kpiCards.find((c) => c.id === activeFilter)?.label || "" }]
            : STATUS_OPTIONS
        }
'@.TrimEnd("`r", "`n")
Edit $page 'statusPredicate={statusPredicate}' 'statusPredicate={isInfoView ? () => true : statusPredicate}'
Edit $page '        data={mappings}' @'
        data={isInfoView ? infoRows : mappings}
        tableLoading={loading}
'@.TrimEnd("`r", "`n")
Edit $page '        columns={columns}' '        columns={isInfoView ? infoColumns : columns}'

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