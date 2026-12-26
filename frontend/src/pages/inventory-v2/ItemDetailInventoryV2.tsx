import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronRight, Printer } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TabFade } from "../../components/ui/tab-fade";
import { ItemDetailSkeleton } from "../../components/items/detail/ItemTabSkeleton";
import { BomV2PickerProvider } from "../../features/bom/BomV2PickerContext";
import { itemService } from "../../api/itemService";
import { itemDisplayCode } from "../../lib/itemFilters";
import { isInventoryV2RawMaterialGroupParent } from "../../lib/inventoryV2GradeCatalog";
import type { ItemDetailTab } from "../../components/items/ItemRowMenu";
import {
  ItemDetailBomTab,
  ItemDetailCertificationsTab,
  ItemDetailPurchasingTab,
  ItemDetailRoutingTab,
  ItemDetailSalesTab,
} from "../../components/items/detail/ItemDetailTabs";
import { ItemDetailCadTab } from "../../components/items/detail/ItemDetailCadTab";
import { ItemDetailVendorsTab } from "../../components/items/detail/ItemDetailVendorsTab";
import { ItemDetailInventoryTab } from "../../components/items/detail/ItemDetailInventoryTab";
import { ItemDetailProductionLotsTab } from "../../components/items/detail/ItemDetailProductionLotsTab";
import { ItemDetailQuotationsTab } from "../../components/items/detail/ItemDetailQuotationsTab";
import { ItemDetailDetailsTab } from "../../components/items/detail/ItemDetailDetailsTab";
import { ItemDetailStepper } from "../../components/items/detail/ItemDetailStepper";
import {
  getAvailableQty,
  getMinimumStock,
  isAssembliesComponent,
  isBuyItem,
  isLowStock,
  isMakeItem,
} from "../../lib/itemFilters";
import type { CatalogItem } from "../../types/item.types";
import { PrintLabelModal } from "../../components/items/detail/PrintLabelModal";
import toast from "react-hot-toast";
import { inventoryV2GroupService } from "../../api/inventoryV2GroupService";
import {
  buildV2GroupCheckParams,
  rawFieldsFromGroupParentItem,
} from "../../components/items/createItemModalV2.logic";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  RAW_MATERIAL_CATEGORY,
  TOOLING_CATEGORY,
  TOOLING_SUBTYPES,
} from "../../types/item.types";
import { toolingGroupCheckParamsFromCatalogItem } from "../../components/items/createItemModalV2.logic";

const ALL_TABS: {
  id: ItemDetailTab;
  label: string;
  makeOnly?: boolean;
  buyOnly?: boolean;
  assemblyOrMake?: boolean;
}[] = [
  { id: "details", label: "Details" },
  { id: "inventory", label: "Inventory" },
  { id: "production", label: "Production lots", assemblyOrMake: true },
  { id: "bom", label: "BOM", makeOnly: true },
  { id: "routing", label: "Routing", makeOnly: true },
  { id: "sales", label: "Sales" },
  { id: "purchasing", label: "Purchasing", buyOnly: true },
  { id: "vendors", label: "Vendors", buyOnly: true },
  { id: "quotations", label: "Quotations" },
  { id: "certifications", label: "Certification" },
  { id: "cadmodel", label: "3D Model" },
];

const ItemDetailInventoryV2Page: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [item, setItem] = useState<CatalogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPrintLabelModal, setShowPrintLabelModal] = useState(false);

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const tabParam = (searchParams.get("tab") || "details") as ItemDetailTab;
  const tabQuery = searchParams.get("tab") || "";

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const requestedTab = searchParams.get("tab") || "details";
    (async () => {
      setLoading(true);
      setError(null);
      let redirecting = false;
      try {
        const data = await itemService.getById(id);
        if (cancelled) return;

        const parentId = data.parentItemId ?? data.parent_item_id;
        const isGroupParent = Boolean(data.isGroup ?? data.is_group);

        if (parentId) {
          const allowSizeRowView =
            requestedTab === "inventory" ||
            requestedTab === "details" ||
            requestedTab === "vendors" ||
            requestedTab === "purchasing";
          if (!allowSizeRowView) {
            redirecting = true;
            navigate(`/inventory-v2/view/${parentId}`, { replace: true });
            return;
          }
        } else if (!isGroupParent) {
          const cat = String(data.inventory_category || "").trim();
          if (cat === RAW_MATERIAL_CATEGORY && data.material_form) {
            const groupParams = buildV2GroupCheckParams(rawFieldsFromGroupParentItem(data));
            if (groupParams) {
              try {
                const g = await inventoryV2GroupService.checkGroup(groupParams);
                if (g.exists && g.parentId && g.parentId !== data.id) {
                  redirecting = true;
                  navigate(`/inventory-v2/view/${g.parentId}`, { replace: true });
                  return;
                }
              } catch {
                /* legacy row without v2 group */
              }
            }
          } else if (cat === TOOLING_CATEGORY && data.tool_id) {
            const groupParams = toolingGroupCheckParamsFromCatalogItem(data, TOOLING_SUBTYPES);
            if (groupParams) {
              try {
                const g = await inventoryV2GroupService.checkGroup(groupParams);
                if (g.exists && g.parentId && g.parentId !== data.id) {
                  redirecting = true;
                  navigate(`/inventory-v2/view/${g.parentId}`, { replace: true });
                  return;
                }
              } catch {
                /* legacy row without v2 group */
              }
            }
          }
        } else if (searchParams.get("tab") === "sizes") {
          redirecting = true;
          navigate(`/inventory-v2/view/${data.id}`, { replace: true });
          return;
        }

        setItem(data);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Failed to load item");
      } finally {
        if (!cancelled && !redirecting) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, refreshTrigger, navigate, tabQuery]);

  const visibleTabs = useMemo(() => {
    if (!item) return ALL_TABS.filter((t) => !t.makeOnly && !t.buyOnly && !t.assemblyOrMake);
    const isAssembly =
      String(item.inventory_category || "").trim() === ASSEMBLIES_COMPONENT_CATEGORY;
    return ALL_TABS.filter((t) => {
      if (t.id === "sizes") return false;
      // Assemblies are inventory here; BOM lives on Items 2 for the same row.
      if (t.id === "bom" && isAssembliesComponent(item)) return false;
      if (t.makeOnly && !isMakeItem(item)) return false;
      if (t.buyOnly && !isBuyItem(item)) return false;
      if (t.assemblyOrMake && !isMakeItem(item) && !isAssembly) return false;
      return true;
    });
  }, [item]);

  const activeTab = visibleTabs.some((t) => t.id === tabParam) ? tabParam : "details";
  const routingUnsavedDraftsRef = useRef(false);
  const scannedGrn = (searchParams.get("grn") || "").trim();
  const grnDeepLinkAppliedRef = useRef(false);

  useEffect(() => {
    if (!scannedGrn || !item || grnDeepLinkAppliedRef.current) return;
    if (activeTab === "inventory") {
      grnDeepLinkAppliedRef.current = true;
      return;
    }
    grnDeepLinkAppliedRef.current = true;
    const next = new URLSearchParams(searchParams);
    next.set("tab", "inventory");
    setSearchParams(next, { replace: true });
  }, [scannedGrn, item, activeTab, searchParams, setSearchParams]);

  const setTab = (tab: ItemDetailTab) => {
    if (
      activeTab === "routing" &&
      tab !== "routing" &&
      routingUnsavedDraftsRef.current &&
      !window.confirm(
        "You have routing steps that are not saved yet. Leave this tab? Unsaved steps will be lost."
      )
    ) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (tab === "details") next.delete("tab");
    else next.set("tab", tab);
    setSearchParams(next, { replace: true });
  };

  const listPath = "/inventory-v2";
  const listLabel = "Inventory 2";
  const fromInventory = true;

  const handlePrint = async () => {
    if (!item) return;

    const toastId = toast.loading("Generating PDF...");
    try {
      const code = itemDisplayCode(item);
      const filename =
        code !== "—" ? `Item Report · ${code}.pdf` : `Item-Report-${item.id}.pdf`;
      await itemService.downloadManufacturingTravelerPdf(item.id, filename);
      toast.dismiss(toastId);
      toast.success("PDF downloaded");
    } catch (err: any) {
      toast.dismiss(toastId);
      console.error("Error generating item report PDF:", err);
      toast.error(err?.message || "Failed to generate PDF");
    }
  };

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <ItemDetailSkeleton tab={tabParam} />
      </DashboardLayout>
    );
  }

  if (error || !item) {
    return (
      <DashboardLayout hideHeader>
        <div className="p-12 text-center">
          <p className="text-lg font-semibold text-gray-900 mb-2">Item not found</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => navigate(listPath)}
            className="px-5 py-2.5 bg-[#BF0B1B] text-white rounded-full text-sm font-semibold"
          >
            Back to {listLabel}
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const breadcrumbId = isInventoryV2RawMaterialGroupParent(item)
    ? String(item.material_grade || item.itemName || "").trim() || itemDisplayCode(item)
    : itemDisplayCode(item);
  const lastUpdated = item.updatedAt
    ? new Date(item.updatedAt).toLocaleString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const ageInDays = item.createdAt 
    ? Math.floor((new Date().getTime() - new Date(item.createdAt).getTime()) / (1000 * 60 * 60 * 24)) 
    : 0;

  return (
    <DashboardLayout hideHeader>
      <div className="flex flex-col min-h-full bg-[#f8f9fa] print:bg-white">
        {/* Header bar */}
        <div className="bg-transparent px-4 sm:px-6 py-3 sm:py-4 flex flex-col gap-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Link to={listPath} className="hover:text-[#BF0B1B] font-medium">
                {listLabel}
              </Link>
              <ChevronRight className="w-4 h-4 text-gray-400" />
              <span className="font-semibold text-[#1F192F]">{breadcrumbId}</span>
              {item?.revision && (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-gray-200 text-gray-800">
                  Rev {item.revision}
                </span>
              )}
              {lastUpdated && (
                <span className="text-gray-400 ml-2 hidden sm:inline">Last Updated: {lastUpdated}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {fromInventory && (
                <button
                  type="button"
                  onClick={() => setShowPrintLabelModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  <Printer className="w-4 h-4" /> Print Label
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1F192F] text-white text-sm font-semibold hover:bg-gray-800"
              >
                <Printer className="w-4 h-4" /> Print Item
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-6 print:hidden">
          <div className="mb-2">
            <ItemDetailStepper
              tabs={visibleTabs}
              activeTab={activeTab}
              onChange={setTab}
              variant="inventory-v2"
            />
          </div>
        </div>

        {/* Tab content */}
        <div className="flex-1 px-4 sm:px-6 pb-6 overflow-y-auto">
          {item && isLowStock(item) && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-red-800 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300">
              <span className="text-lg">⚠️</span>
              <div>
                <h4 className="text-sm font-bold text-red-950">Low Stock Alert</h4>
                <p className="text-xs text-red-700 mt-0.5">
                  Available quantity ({getAvailableQty(item)}) is below the configured minimum stock level (
                  {getMinimumStock(item)}).
                  {(item.isGroup ?? item.is_group) &&
                    " For material groups, available stock is the total across all sizes."}
                </p>
              </div>
            </div>
          )}
          <div
            className={
              activeTab === "bom"
                ? "min-h-[300px]"
                : activeTab === "details" ||
                    activeTab === "production" ||
                    activeTab === "cadmodel" ||
                    activeTab === "certifications"
                  ? "min-h-[300px]"
                  : "bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6 min-h-[300px] sm:min-h-[500px]"
            }
          >
            <TabFade key={activeTab}>
            {activeTab === "details" && (
              <ItemDetailDetailsTab
                item={item}
                variant="inventory-v2"
                ageInDays={ageInDays}
                onItemUpdated={() => setRefreshTrigger((t) => t + 1)}
                onV2GroupDeleted={() => navigate("/inventory-v2")}
              />
            )}
            {activeTab === "bom" && (
              <ItemDetailBomTab
                item={item}
                rawMaterialPickerV2
                onItemUpdated={() => setRefreshTrigger((t) => t + 1)}
                onGoToDetails={() => setTab("details")}
              />
            )}
            {activeTab === "routing" && (
              <ItemDetailRoutingTab
                item={item}
                onUnsavedLocalDraftsChange={(has) => {
                  routingUnsavedDraftsRef.current = has;
                }}
                onItemUpdated={() => setRefreshTrigger((t) => t + 1)}
                onGoToDetails={() => setTab("details")}
              />
            )}
            {activeTab === "sales" && <ItemDetailSalesTab item={item} />}
            {activeTab === "purchasing" && <ItemDetailPurchasingTab item={item} />}
            {activeTab === "vendors" && <ItemDetailVendorsTab item={item} />}
            {activeTab === "inventory" && (
              <ItemDetailInventoryTab
                item={item}
                inventoryV2
                onInventoryChange={() => setRefreshTrigger((prev) => prev + 1)}
              />
            )}
            {activeTab === "quotations" && <ItemDetailQuotationsTab item={item} />}
            {activeTab === "production" && <ItemDetailProductionLotsTab item={item} />}
            {activeTab === "custom" && (
              <PlaceholderTab text="Custom information will be displayed here." />
            )}
            {activeTab === "certifications" && <ItemDetailCertificationsTab item={item} />}
            {activeTab === "cadmodel" && <ItemDetailCadTab item={item} />}
            </TabFade>
          </div>
        </div>
      </div>

      {showPrintLabelModal && (
        <PrintLabelModal
          itemId={item.id}
          itemName={item.itemName || ""}
          itemTitle={item.itemTitle || ""}
          itemSubtitle={item.itemSubtitle || ""}
          detailLinkKind="inventory-v2"
          onClose={() => setShowPrintLabelModal(false)}
        />
      )}
    </DashboardLayout>
  );
};

const PlaceholderTab = ({ text }: { text: string }) => (
  <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500">{text}</div>
);

export const ItemDetailInventoryV2: React.FC = () => (
  <BomV2PickerProvider>
    <ItemDetailInventoryV2Page />
  </BomV2PickerProvider>
);

