import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PlugZap, RefreshCw, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { integrationService } from "../../api/integrationService";
import { useIntegrations } from "../../hooks/useIntegrations";
import type { IntegrationEntityType, IntegrationProvider, MappingRow } from "../../types/integration.types";

const spark = (_seed: number) => Array(7).fill({ value: 50 });

const PROVIDERS: { key: IntegrationProvider; label: string }[] = [
  { key: "xero", label: "Xero" },
  { key: "quickbooks", label: "QuickBooks" },
];

const ENTITIES: { key: IntegrationEntityType; label: string; entity_type: "item" | "vendor" | "customer" }[] = [
  { key: "items", label: "Items", entity_type: "item" },
  { key: "vendors", label: "Vendors", entity_type: "vendor" },
  { key: "customers", label: "Customers", entity_type: "customer" },
];

export const IntegrationsPage: React.FC = () => {
  const [provider, setProvider] = useState<IntegrationProvider>("xero");
  const [entity, setEntity] = useState<IntegrationEntityType>("items");

  const { loading, error, quickbooksStatus, xeroStatus, mappings, external, refetch } = useIntegrations(provider, entity);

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

  const statCards: StatCardData[] = [
    {
      title: "Connected Realms",
      value: connectedCount,
      subtitle: `${provider === "xero" ? "Tenants" : "Companies"} connected`,
      percentage: "—",
      icon: <PlugZap className="text-[#A00000] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FDF4F6]",
      sparklineData: spark(2),
      sparklineColor: "#A00000",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffe4e6_0%,_transparent_60%)]",
    },
    {
      title: "Mapped Rows",
      value: mappings.length,
      subtitle: `Mapped ${entity}`,
      percentage: "—",
      icon: <RefreshCw className="text-[#7C3AED] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F3E8FF]",
      sparklineData: spark(4),
      sparklineColor: "#7C3AED",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ede9fe_0%,_transparent_60%)]",
    },
    {
      title: "External Rows",
      value: external.length,
      subtitle: `Fetched from ${provider}`,
      percentage: "—",
      icon: <PlugZap className="text-[#059669] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#ECFDF5]",
      sparklineData: spark(6),
      sparklineColor: "#059669",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#d1fae5_0%,_transparent_60%)]",
    },
    {
      title: "Items linked",
      value: `${linkedCounts.linked}/${linkedCounts.items}`,
      subtitle: "Backend link count snapshot",
      percentage: "—",
      icon: <PlugZap className="text-[#D97706] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFFBEB]",
      sparklineData: spark(8),
      sparklineColor: "#D97706",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#fef3c7_0%,_transparent_60%)]",
    },
  ];

  const columns: ColumnDef<MappingRow>[] = [
    { header: "MRP Name", cell: (r) => <span className="font-semibold">{r.mrp_name || "—"}</span> },
    { header: "MRP Code", cell: (r) => r.mrp_code || String(r.mrp_id) },
    { header: "Type", cell: (r) => r.entity_type },
    { header: "Linked External", cell: (r) => r.external_name || r.external_id },
    { header: "Provider", cell: (r) => r.provider },
    {
      header: "Action",
      cell: (r) => (
        <button
          type="button"
          onClick={() => {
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
                  toast.error(err?.response?.data?.error || "Failed to remove mapping");
                }
              },
            });
          }}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-gray-200 text-sm font-semibold hover:bg-gray-50"
        >
          <Trash2 className="w-4 h-4" />
          Remove
        </button>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Accounting Integrations</h1>
            <p className="text-sm text-gray-500 mt-1">
              QuickBooks/Xero connection + entity mapping. Xero vendor/PO/invoice links stay in AmpraCore
              even if OAuth expires — use Reconnect to restore API access.
            </p>
            {provider === "xero" && xeroStatus && (
              <p className="text-xs mt-2 font-medium text-gray-600">
                OAuth:{" "}
                <span className={xeroStatus.oauthLive ? "text-emerald-700" : "text-amber-700"}>
                  {xeroStatus.oauthLive ? "Connected" : "Needs reconnect"}
                </span>
                {" · "}
                Linked POs {xeroStatus.counts?.purchaseOrders?.linkedToXero ?? 0}
                {" · "}
                Invoices {xeroStatus.counts?.invoices?.linkedToXero ?? 0}
                {" · "}
                Vendors {xeroStatus.counts?.vendors?.linkedToXero ?? 0}
              </p>
            )}
            {provider === "xero" && (
              <p className="text-xs text-gray-400 mt-1 max-w-2xl">
                Closing or logging out of Xero in Chrome does not disconnect AmpraCore. Tokens live on the server and
                refresh automatically. Only Disconnect OAuth (or revoking the app in Xero) signs AmpraCore out.
              </p>
            )}
            {provider === "xero" &&
              (xeroStatus?.connections || []).some((c) => c.lastAuthFailure) && (
                <p className="text-xs text-amber-700 mt-1">
                  Last auth issue:{" "}
                  {(() => {
                    const failure = (xeroStatus?.connections || []).find((c) => c.lastAuthFailure)?.lastAuthFailure;
                    if (!failure) return "unknown";
                    if (typeof failure === "string") return failure;
                    return failure.reason || "unknown";
                  })()}
                  . Click Reconnect Xero if API calls keep failing.
                </p>
              )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => (window.location.href = `/api/integrations/xero/connect`)}
              className="px-4 py-2 rounded-full bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
              title="Reconnect restores API access without wiping AmpraCore Xero links"
            >
              {xeroStatus?.oauthLive ? "Reconnect Xero" : "Connect Xero"}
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
                        toast.success(result?.message || "Xero OAuth disconnected — entity links kept");
                        refetch();
                      } catch (err: any) {
                        toast.error(err?.response?.data?.error || "Disconnect failed");
                      }
                    },
                  });
                }}
                className="px-4 py-2 rounded-full border border-amber-200 bg-amber-50 text-amber-900 text-sm font-semibold hover:bg-amber-100"
              >
                Disconnect OAuth
              </button>
            )}
            <button
              type="button"
              onClick={() => (window.location.href = `/api/integrations/quickbooks/connect`)}
              className="px-4 py-2 rounded-full bg-green-700 text-white text-sm font-semibold hover:bg-green-800"
            >
              Connect QuickBooks
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await integrationService.testConnection(provider);
                  toast.success("Connection test triggered");
                  refetch();
                } catch (err: any) {
                  toast.error(err?.response?.data?.error || "Test failed");
                }
              }}
              className="px-4 py-2 rounded-full border border-gray-200 text-sm font-semibold hover:bg-gray-50"
            >
              Test {provider === "xero" ? "Xero" : "QuickBooks"}
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-4 py-2 rounded-full border border-gray-200 text-sm font-semibold hover:bg-gray-50"
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
          {statCards.map((card, idx) => (
            <StatCard key={card.title} {...card} index={idx} />
          ))}
        </div>

        <div className="bg-white rounded-[24px] border border-gray-100 p-4 flex flex-wrap gap-2 items-center">
          <div className="flex gap-2">
            {PROVIDERS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setProvider(p.key)}
                className={`px-4 py-2 rounded-full text-sm font-semibold ${provider === p.key ? "bg-[#A00000] text-white" : "bg-gray-100 text-gray-700"
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="w-px h-6 bg-gray-200 mx-2 hidden sm:block" />
          <div className="flex gap-2">
            {ENTITIES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setEntity(t.key)}
                className={`px-4 py-2 rounded-full text-sm font-semibold ${entity === t.key ? "bg-black text-white" : "bg-gray-100 text-gray-700"
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="ml-auto">
            <Link to="/dashboard" className="text-sm font-semibold text-[#A00000] hover:underline">
              Back to dashboard
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
          </div>
        ) : error ? (
          <div className="bg-red-50 text-red-700 p-4 rounded-xl border border-red-100">
            <div className="font-semibold">Failed to load integrations</div>
            <div className="text-sm mt-1">{error}</div>
          </div>
        ) : (
          <DataTable
            title="Entity mappings"
            description={`MRP ↔ ${provider} mappings (${entity})`}
            data={mappings}
            columns={columns}
            searchPlaceholder="Search mappings…"
            searchPredicate={(r, s) => {
              const q = s.toLowerCase();
              return [r.mrp_name, r.mrp_code, r.external_name, r.external_id, r.entity_type, r.provider]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
            }}
          />
        )}
      </div>
    </DashboardLayout>
  );
};

