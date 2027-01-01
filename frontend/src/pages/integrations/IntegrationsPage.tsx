import { PageSkeleton } from "@/components/ui/PageSkeleton";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { integrationService } from "../../api/integrationService";
import { useIntegrations } from "../../hooks/useIntegrations";
import { exportToCsv } from "../../lib/exportCsv";
import type {
  IntegrationEntityType,
  IntegrationProvider,
  MappingRow,
} from "../../types/integration.types";

const flatSpark = (val: number) => [val, val, val, val, val, val, val];

const PROVIDERS: { key: IntegrationProvider; label: string }[] = [
  { key: "xero", label: "Xero" },
  { key: "quickbooks", label: "QuickBooks" },
];

const ENTITIES: {
  key: IntegrationEntityType;
  label: string;
  entity_type: "item" | "vendor" | "customer";
}[] = [
  { key: "items", label: "Items", entity_type: "item" },
  { key: "vendors", label: "Vendors", entity_type: "vendor" },
  { key: "customers", label: "Customers", entity_type: "customer" },
];

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Types", value: "all" },
  { label: "Items", value: "item" },
  { label: "Vendors", value: "vendor" },
  { label: "Customers", value: "customer" },
];

export const IntegrationsPage: React.FC = () => {
  const [provider, setProvider] = useState<IntegrationProvider>("xero");
  const [entity, setEntity] = useState<IntegrationEntityType>("items");
  const [activeFilter, setActiveFilter] = useState("all");
  const [testing, setTesting] = useState(false);

  const {
    loading,
    error,
    quickbooksStatus,
    xeroStatus,
    mappings,
    external,
    refetch,
  } = useIntegrations(provider, entity);

  // Card / dropdown se type chuno to wahi tab bhi khule, warna table khali rehta
  const selectFilter = (value: string) => {
    if (value === "item") setEntity("items");
    if (value === "vendor") setEntity("vendors");
    if (value === "customer") setEntity("customers");
    setActiveFilter(value);
  };

  const providerStatus = provider === "xero" ? xeroStatus : quickbooksStatus;
  const connectedCount = providerStatus?.connections?.length ?? 0;

  const linkedCounts = useMemo(() => {
    const c = providerStatus?.counts || {};
    const items = c.items?.total ?? 0;
    const linked =
      provider === "xero"
        ? c.items?.linkedToXero ?? 0
        : c.items?.linkedToQuickBooks ?? 0;
    return { items, linked };
  }, [providerStatus, provider]);

  const searchPredicate = useCallback((r: MappingRow, term: string) => {
    const q = term.toLowerCase();
    return [
      r.mrp_name,
      r.mrp_code,
      r.external_name,
      r.external_id,
      r.entity_type,
      r.provider,
    ]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  }, []);

  const statusPredicate = useCallback((r: MappingRow, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    return String(r.entity_type || "").toLowerCase() === filterValue.toLowerCase();
  }, []);

  if (loading && !xeroStatus && !quickbooksStatus) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  const oauthLive =
    provider === "xero" ? Boolean(xeroStatus?.oauthLive) : connectedCount > 0;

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
    {
      id: "all",
      label: "Mapped Rows",
      count: mappings.length,
      amount: `Mapped ${entity}`,
      sparklineData: flatSpark(mappings.length),
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "item",
      label: "Items Linked",
      count: `${linkedCounts.linked}/${linkedCounts.items}`,
      amount: "Sync snapshot",
      sparklineData: flatSpark(linkedCounts.linked),
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "external",
      label: "External Rows",
      count: external.length,
      amount: `From ${provider}`,
      sparklineData: flatSpark(external.length),
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
    {
      id: "realms",
      label: "Connected Realms",
      count: connectedCount,
      amount: provider === "xero" ? "Tenants" : "Companies",
      sparklineData: flatSpark(connectedCount),
      accentColor: "#8B2CF5",
      activeBackground: "linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)",
    },
    {
      id: "oauth",
      label: "OAuth Status",
      count: oauthLive ? "Live" : "Offline",
      amount: provider.toUpperCase(),
      sparklineData: flatSpark(oauthLive ? 1 : 0),
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
  ];

  const columns: ManagementTableColumn<MappingRow>[] = [
    {
      header: "MRP Name",
      sortValue: (r) => r.mrp_name || "",
      className: "min-w-[200px]",
      cell: (r) => (
        <span className="font-semibold text-[#111827] text-[13px]">
          {r.mrp_name || "—"}
        </span>
      ),
    },
    {
      header: "MRP Code",
      sortValue: (r) => r.mrp_code || String(r.mrp_id),
      className: "w-[140px] whitespace-nowrap",
      cell: (r) => (
        <span className="font-semibold text-[#9E0000] text-[13px]">
          {r.mrp_code || String(r.mrp_id)}
        </span>
      ),
    },
    {
      header: "Type",
      sortValue: (r) => r.entity_type,
      className: "w-[120px] whitespace-nowrap",
      cell: (r) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-gray-100 text-gray-700 capitalize">
          {r.entity_type}
        </span>
      ),
    },
    {
      header: "Linked External",
      sortValue: (r) => r.external_name || r.external_id,
      className: "min-w-[190px]",
      cell: (r) => (
        <span className="text-[13px] font-medium text-gray-700">
          {r.external_name || r.external_id}
        </span>
      ),
    },
    {
      header: "Provider",
      sortValue: (r) => r.provider,
      className: "w-[120px] whitespace-nowrap",
      cell: (r) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-sky-50 text-sky-700 uppercase">
          {r.provider}
        </span>
      ),
    },
    {
      header: "Action",
      className: "w-[92px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (r) => (
        <div className="flex items-center justify-center">
          <button
            type="button"
            title={r.id > 0 ? "Remove mapping" : "Auto link - remove available nahi"}
            disabled={r.id <= 0}
            aria-label="Remove mapping"
            onClick={(e) => {
              e.stopPropagation();
              showConfirmModal({
                title: "Remove this entity mapping?",
                message:
                  "This unlinks only this one AmpraCore record from Xero/QuickBooks. It does not disconnect the whole Xero account.",
                confirmText: "Remove",
                cancelText: "Cancel",
                type: "danger",
                onConfirm: async () => {
                  try {
                    await integrationService.removeMapping(r.id);
                    toast.success("Mapping removed");
                    refetch();
                  } catch (err: any) {
                    toast.error(
                      err?.response?.data?.error || "Failed to remove mapping"
                    );
                  }
                },
              });
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const infoColumns: ManagementTableColumn<MappingRow>[] = [
    { header: "Name", className: "min-w-[200px]", sortValue: (r) => r.mrp_name || "", cell: (r) => <span className="font-semibold text-[#111827]">{r.mrp_name}</span> },
    { header: "ID / Code", sortValue: (r) => r.mrp_code || "", cell: (r) => <span className="font-semibold text-[#9E0000] break-all">{r.mrp_code}</span> },
    { header: "Type", sortValue: (r) => r.entity_type, cell: (r) => <span className="capitalize">{r.entity_type}</span> },
    { header: "Status", sortValue: (r) => r.external_name || "", cell: (r) => r.external_name },
    { header: "Provider", sortValue: (r) => r.provider, cell: (r) => <span className="uppercase">{r.provider}</span> },
  ];

  const subtitleParts: string[] = [];
  if (provider === "xero" && xeroStatus) {
    subtitleParts.push(
      `OAuth: ${xeroStatus.oauthLive ? "Connected" : "Needs reconnect"}`
    );
    subtitleParts.push(
      `POs ${xeroStatus.counts?.purchaseOrders?.linkedToXero ?? 0}`
    );
    subtitleParts.push(
      `Invoices ${xeroStatus.counts?.invoices?.linkedToXero ?? 0}`
    );
    subtitleParts.push(
      `Vendors ${xeroStatus.counts?.vendors?.linkedToXero ?? 0}`
    );
    const failure = (xeroStatus.connections || []).find(
      (c) => c.lastAuthFailure
    )?.lastAuthFailure;
    if (failure) {
      const reason =
        typeof failure === "string" ? failure : failure.reason || "unknown";
      subtitleParts.push(`Last auth issue: ${reason}`);
    }
  } else {
    subtitleParts.push(
      "QuickBooks/Xero connection and entity mapping"
    );
  }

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
      <div className="inline-flex items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80">
        {PROVIDERS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setProvider(p.key)}
            className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${
              provider === p.key
                ? "bg-white text-[#9E0000] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="inline-flex items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80">
        {ENTITIES.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setEntity(t.key);
              setActiveFilter("all");
            }}
            className={`h-8 px-2.5 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${
              entity === t.key
                ? "bg-white text-gray-900 shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={testing}
        onClick={async () => {
          setTesting(true);
          try {
            await integrationService.testConnection(provider);
            toast.success("Connection test triggered");
            refetch();
          } catch (err: any) {
            toast.error(err?.response?.data?.error || "Test failed");
          } finally {
            setTesting(false);
          }
        }}
        className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
      >
        Test
      </button>

      {provider === "xero" && (
        <button
          type="button"
          onClick={() => {
            showConfirmModal({
              title: "Disconnect Xero OAuth?",
              message:
                "This only signs AmpraCore out of Xero API access. Vendor, PO, invoice, and item links stay saved and become active again after you Connect Xero.",
              confirmText: "Disconnect OAuth",
              cancelText: "Cancel",
              type: "warning",
              onConfirm: async () => {
                try {
                  const result = await integrationService.disconnectXero();
                  toast.success(
                    result?.message || "Xero OAuth disconnected — entity links kept"
                  );
                  refetch();
                } catch (err: any) {
                  toast.error(err?.response?.data?.error || "Disconnect failed");
                }
              },
            });
          }}
          className="h-9 px-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[13px] font-semibold hover:bg-amber-100 transition-colors cursor-pointer"
        >
          Disconnect OAuth
        </button>
      )}
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <TagGatedSection entityType="integrations" sectionKey="accounting_integrations">
      <ManagementListShell
        title="Accounting Integrations"
        subtitle={
          error
            ? `${subtitleParts.join(" · ")} · Notice: ${error}`
            : subtitleParts.join(" · ")
        }
        headerExtra={refreshButton}
        toolbar={toolbarControls}
        primaryActionLabel={
          provider === "xero"
            ? xeroStatus?.oauthLive
              ? "Reconnect Xero"
              : "Connect Xero"
            : "Connect QuickBooks"
        }
        onPrimaryAction={() => {
          window.location.href =
            provider === "xero"
              ? "/api/integrations/xero/connect"
              : "/api/integrations/quickbooks/connect";
        }}
        disableCsvDatePrompt
        onExport={(rows) =>
          exportToCsv(
            `integrations-${provider}-${entity}-${new Date().toISOString().slice(0, 10)}`,
            rows,
            [
              { header: "MRP Name", value: (r) => r.mrp_name || "" },
              { header: "MRP Code", value: (r) => r.mrp_code || String(r.mrp_id) },
              { header: "Type", value: (r) => r.entity_type },
              {
                header: "Linked External",
                value: (r) => r.external_name || r.external_id,
              },
              { header: "Provider", value: (r) => r.provider },
            ]
          )
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => {
          if (id === "item") selectFilter("item");
          else setActiveFilter(id);
        }}
        searchPlaceholder="Search mappings..."
        searchPredicate={searchPredicate}
        statusOptions={
          isInfoView
            ? [...STATUS_OPTIONS, { value: activeFilter, label: kpiCards.find((c) => c.id === activeFilter)?.label || "" }]
            : STATUS_OPTIONS
        }
        activeStatus={activeFilter}
        onStatusChange={selectFilter}
        statusPredicate={isInfoView ? () => true : statusPredicate}
        data={isInfoView ? infoRows : mappings}
        tableLoading={loading}
        columns={isInfoView ? infoColumns : columns}
        getRowKey={(r) => r.id}
        ledgerStyle
        emptyTitle={error ? "External sync unavailable" : "No entity mappings found"}
        emptyDescription={
          error
            ? `${error}. Click "${
                provider === "xero"
                  ? xeroStatus?.oauthLive
                    ? "Reconnect Xero"
                    : "Connect Xero"
                  : "Connect QuickBooks"
              }" above or switch provider.`
            : "Try switching provider, entity type, or clearing your search term."
        }
      />
      </TagGatedSection>
    </DashboardLayout>
  );
};
