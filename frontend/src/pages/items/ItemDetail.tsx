import { TabFade } from "../../components/ui/tab-fade";
import { ItemDetailSkeleton } from "../../components/items/detail/ItemTabSkeleton";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronRight, Pencil, Printer } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { itemService } from "../../api/itemService";
import { itemDisplayCode } from "../../lib/itemFilters";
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
import { ItemDetailMetrics } from "../../components/items/detail/ItemDetailMetrics";
import { ItemDetailStepper } from "../../components/items/detail/ItemDetailStepper";
import { isMakeItem, isBuyItem } from "../../lib/itemFilters";
import { ASSEMBLIES_COMPONENT_CATEGORY } from "../../types/item.types";
import type { CatalogItem } from "../../types/item.types";
import { PrintLabelModal } from "../../components/items/detail/PrintLabelModal";
import toast from "react-hot-toast";
import { BomV2PickerProvider } from "../../features/bom/BomV2PickerContext";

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

const ItemDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isItemsV2Detail = location.pathname.includes("/items-v2/");
  const bomV2Picker = true;
  const [item, setItem] = useState<CatalogItem | null>(null);
  const [inventory, setInventory] = useState<any>(null);
  const [supply, setSupply] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPrintLabelModal, setShowPrintLabelModal] = useState(false);

  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const fromInventory = searchParams.get("from") === "inventory";
  const tabParam = (searchParams.get("tab") || "details") as ItemDetailTab;

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [data, invData, supplyData] = await Promise.all([
          itemService.getById(id),
          itemService.getInventory(id).catch(() => null),
          itemService.getExpectedSupply(id).catch(() => null),
        ]);
        if (!cancelled) {
          setItem(data);
          setInventory(invData);
          setSupply(supplyData);
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Failed to load item");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, refreshTrigger]);

  const catalogItemsDetail = !fromInventory;

  const visibleTabs = useMemo(() => {
    const filterBuyTabsForCatalog = (tabs: typeof ALL_TABS) =>
      catalogItemsDetail ? tabs.filter((t) => t.id !== "purchasing" && t.id !== "vendors") : tabs;

    if (!item) return filterBuyTabsForCatalog(ALL_TABS.filter((t) => !t.makeOnly && !t.buyOnly));
    const includeMakeTabsForDeepLink = tabParam === "bom" || tabParam === "routing";
    const isAssembly =
      String(item.inventory_category || "").trim() === ASSEMBLIES_COMPONENT_CATEGORY;
    return filterBuyTabsForCatalog(
      ALL_TABS.filter((t) => {
        if (t.makeOnly && !isMakeItem(item) && !includeMakeTabsForDeepLink) return false;
        if (t.buyOnly && !isBuyItem(item)) return false;
        if (t.assemblyOrMake && !isMakeItem(item) && !isAssembly) return false;
        return true;
      })
    );
  }, [item, catalogItemsDetail, tabParam]);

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

  const listPath = fromInventory ? "/inventory" : isItemsV2Detail ? "/items-v2" : "/items";
  const listLabel = fromInventory ? "Inventory" : isItemsV2Detail ? "Items 2" : "Items";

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

  const breadcrumbId = itemDisplayCode(item);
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

  /** Items module detail (not opened from legacy Inventory list). */
  const itemsV2DetailsChrome = item ? !fromInventory : false;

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
              {!isItemsV2Detail && (
                <button
                  type="button"
                  onClick={() => setTab("details")}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#BF0B1B] hover:underline"
                >
                  <Pencil className="w-4 h-4" /> Edit
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-6 print:hidden">
          <div className="mb-2">
            <ItemDetailStepper
              tabs={visibleTabs}
              activeTab={activeTab}
              onChange={setTab}
              variant={itemsV2DetailsChrome ? "inventory-v2" : "default"}
            />
          </div>

          {activeTab === "details" && fromInventory && (
            <ItemDetailMetrics
              onHand={supply?.onHand ?? item.inventory?.quantityOnHand ?? 0}
              available={supply?.available ?? item.inventory?.quantityAvailable ?? 0}
              inventoryLevel={inventory?.inventory?.reorderLevel ?? item.minimum_stock_level ?? item.minStockOnHand ?? 0}
              demands={supply?.demand ?? 0}
              unitCost={Number(item.perUnitPrice ?? item.default_unit_price ?? 0)}
              age={ageInDays}
            />
          )}
        </div>

        {/* Tab content */}
        <div className="flex-1 px-4 sm:px-6 pb-6 overflow-y-auto">
          {item && (item.minStockOnHand ?? item.minimum_stock_level ?? 0) > 0 && 
           (item.inventory?.quantityOnHand ?? 0) < (item.minStockOnHand ?? item.minimum_stock_level ?? 0) && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-red-800 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300">
              <span className="text-lg">⚠️</span>
              <div>
                <h4 className="text-sm font-bold text-red-950">Low Stock Alert</h4>
                <p className="text-xs text-red-700 mt-0.5">
                  This item's quantity on hand ({item.inventory?.quantityOnHand ?? 0}) is below the configured minimum stock level ({item.minStockOnHand ?? item.minimum_stock_level ?? 0}).
                </p>
              </div>
            </div>
          )}
          <div
            className={
              activeTab === "bom" ? "min-h-[300px]" : 
              (activeTab === "details" && itemsV2DetailsChrome) || activeTab === "production" || activeTab === "cadmodel" || activeTab === "certifications"
                ? "min-h-[300px]"
                : "bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6 min-h-[300px] sm:min-h-[500px]"
            }
          >
            <TabFade key={activeTab}>
            {activeTab === "details" && (
              <ItemDetailDetailsTab
                item={item}
                variant={itemsV2DetailsChrome ? "items-v2" : "default"}
                ageInDays={ageInDays}
                onItemUpdated={() => setRefreshTrigger((t) => t + 1)}
              />
            )}
            {activeTab === "bom" && (
              <ItemDetailBomTab
                item={item}
                rawMaterialPickerV2={bomV2Picker}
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
                onInventoryChange={() => setRefreshTrigger((prev) => prev + 1)}
              />
            )}
            {activeTab === "quotations" && <ItemDetailQuotationsTab item={item} />}
            {activeTab === "production" && (
              <ItemDetailProductionLotsTab item={item} />
            )}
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
          detailLinkKind={isItemsV2Detail ? "items-v2" : "items"}
          onClose={() => setShowPrintLabelModal(false)}
        />
      )}
    </DashboardLayout>
  );
};

const PlaceholderTab = ({ text }: { text: string }) => (
  <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500">{text}</div>
);

export const ItemDetail: React.FC = () => (
  <BomV2PickerProvider>
    <ItemDetailPage />
  </BomV2PickerProvider>
);

export const ItemDetailItemsV2 = ItemDetail;
