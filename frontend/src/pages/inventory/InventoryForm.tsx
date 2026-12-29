import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Package, Save } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { FormInput } from "../../components/forms/FormInput";
import { FormTextarea } from "../../components/forms/FormTextarea";
import { FormSection } from "../../components/forms/FormSection";
import { FormHeroShell } from "../../components/forms/FormHeroShell";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { itemService } from "../../api/itemService";
import { itemDisplayName, isInventoryCatalogItem } from "../../lib/itemFilters";
import type { CatalogItem } from "../../types/item.types";

export const InventoryForm: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isDirty, setIsDirty] = useState(false);
  const queryItemId = searchParams.get("itemId") || "";

  const [itemId, setItemId] = useState(queryItemId);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [currentQty, setCurrentQty] = useState<number | null>(null);
  const [availableQty, setAvailableQty] = useState<number | null>(null);
  const [adjustment, setAdjustment] = useState("");
  const [adjustType, setAdjustType] = useState<"set" | "add" | "subtract">("set");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    itemService
      .getAllWithInventory()
      .then((rows) => setCatalog(rows.filter(isInventoryCatalogItem)))
      .catch(() => toast.error("Failed to load inventory"))
      .finally(() => setInitialLoading(false));
  }, []);

  useEffect(() => {
    if (queryItemId) setItemId(queryItemId);
  }, [queryItemId]);

  useEffect(() => {
    if (!itemId) {
      setSelected(null);
      setCurrentQty(null);
      setAvailableQty(null);
      return;
    }
    const item = catalog.find((i) => String(i.id) === String(itemId)) ?? null;
    setSelected(item);
    const onHand = item?.inventory?.quantityOnHand ?? null;
    setCurrentQty(onHand);
    setAvailableQty(item?.inventory?.quantityAvailable ?? null);
  }, [itemId, catalog]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId) {
      toast.error("Please select inventory");
      return;
    }

    let newQty = Number(adjustment);
    if (Number.isNaN(newQty)) {
      toast.error("Enter a valid quantity");
      return;
    }
    if (adjustType === "add" && currentQty !== null) newQty = currentQty + newQty;
    if (adjustType === "subtract" && currentQty !== null) newQty = Math.max(0, currentQty - newQty);

    setLoading(true);
    try {
      await itemService.update(itemId, {
        quantityOnHand: newQty,
        material_notes: notes || undefined,
      });
      setIsDirty(false);
      showSuccessToast(`Stock updated to ${newQty}`);
      setTimeout(() => navigate("/inventory"), 0);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to adjust stock");
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <UnsavedChangesGuard isDirty={isDirty} />
      <FormHeroShell
        breadcrumbs={[
          { label: "DASHBOARD", href: "/customers" },
          { label: "INVENTORY", href: "/inventory" },
        ]}
        title="Adjust Stock"
        subtitle="Set, add, or subtract on-hand quantity"
      >
        <TagGatedSection entityType="inventory" sectionKey="inventory_stock_levels" entityId={itemId ? Number(itemId) : null}>
        <form onSubmit={handleSubmit} className="space-y-6" onChangeCapture={() => setIsDirty(true)}>
          <FormSection
            icon={<Package className="w-5 h-5 text-gray-600" />}
            title="Select Inventory"
            subtitle="Choose inventory to adjust"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-gray-700 mb-1">Inventory</label>
                <select
                  required
                  value={itemId}
                  onChange={(e) => setItemId(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#A00000] focus:outline-none"
                >
                  <option value="">Select inventory...</option>
                  {catalog.map((item) => (
                    <option key={item.id} value={item.id}>
                      {itemDisplayName(item)} — on hand: {item.inventory?.quantityOnHand ?? 0}
                    </option>
                  ))}
                </select>
              </div>
              {selected && (
                <>
                  <FormInput label="Current On Hand" value={String(currentQty ?? 0)} readOnly />
                  <FormInput label="Available" value={String(availableQty ?? 0)} readOnly />
                  <FormInput label="Location" value={selected.location || "—"} readOnly />
                  <FormInput label="Type" value={selected.item_type || "—"} readOnly />
                </>
              )}
            </div>
          </FormSection>

          <FormSection
            icon={<Package className="w-5 h-5 text-gray-600" />}
            title="Adjustment"
            subtitle="How to change quantity"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Adjustment Type</label>
                <select
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
                >
                  <option value="set">Set to exact quantity</option>
                  <option value="add">Add to current stock</option>
                  <option value="subtract">Subtract from current stock</option>
                </select>
              </div>
              <FormInput
                label="Quantity"
                type="number"
                min={0}
                required
                value={adjustment}
                onChange={(e) => setAdjustment(e.target.value)}
              />
              <div className="md:col-span-2">
                <FormTextarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </div>
            </div>
          </FormSection>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate("/inventory")}
              className="px-5 py-2.5 rounded-full border border-gray-200 text-sm font-semibold text-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !itemId}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#A00000] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {loading ? "Saving..." : "Apply Adjustment"}
            </button>
          </div>
        </form>
        </TagGatedSection>
      </FormHeroShell>
    </DashboardLayout>
  );
};
