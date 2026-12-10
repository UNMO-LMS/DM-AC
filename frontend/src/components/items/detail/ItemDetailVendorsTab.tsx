import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Edit2, Save, X } from "lucide-react";
import toast from "react-hot-toast";
import { itemService } from "../../../api/itemService";
import { formatItemCurrency } from "../../../lib/itemDetailUtils";
import { isBuyItem } from "../../../lib/itemFilters";
import type { CatalogItem, ItemVendorLink } from "../../../types/item.types";

interface Props {
  item: CatalogItem;
}

function linkUnitCost(v: { unitCost?: number; unitPrice?: number }) {
  const n = v.unitCost ?? v.unitPrice;
  return n != null && Number.isFinite(Number(n)) ? Number(n) : 0;
}

function supplierPartFromNotes(notes?: string | null): string {
  if (!notes) return "";
  const m = /^Supplier P\/N:\s*(.+)$/i.exec(String(notes).trim());
  return m ? m[1].trim() : "";
}

export const ItemDetailVendorsTab: React.FC<Props> = ({ item }) => {
  const [vendors, setVendors] = useState<ItemVendorLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ vendorPartNumber: "", leadTimeDays: 0, unitCost: 0, moq: 0 });

  const [addingVendor, setAddingVendor] = useState(false);
  const [newVendor, setNewVendor] = useState({ vendorId: "", vendorPartNumber: "", leadTimeDays: 0, unitCost: 0, moq: 0 });
  const [vendorSearch, setVendorSearch] = useState("");
  const [vendorResults, setVendorResults] = useState<any[]>([]);
  const [vendorSearchLoading, setVendorSearchLoading] = useState(false);

  const fetchVendors = async () => {
    setLoading(true);
    try {
      const data = await itemService.getVendors(item.id);
      setVendors(data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load vendors for this item.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isBuyItem(item)) return;
    fetchVendors();
  }, [item]);

  useEffect(() => {
    const q = vendorSearch.trim();
    if (newVendor.vendorId || q.length < 1) {
      setVendorResults([]);
      setVendorSearchLoading(false);
      return;
    }
    const delay = setTimeout(async () => {
      setVendorSearchLoading(true);
      try {
        const results = await itemService.searchVendors(q);
        setVendorResults(Array.isArray(results) ? results : []);
      } catch (err) {
        console.error(err);
        setVendorResults([]);
        toast.error("Vendor search failed. Try again.");
      } finally {
        setVendorSearchLoading(false);
      }
    }, 250);
    return () => clearTimeout(delay);
  }, [vendorSearch, newVendor.vendorId]);

  if (!isBuyItem(item)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Vendors are only mapped to Buy items</h3>
        <p className="text-sm text-gray-500">Only items that you purchase have approved vendors.</p>
      </div>
    );
  }

  const handleAddVendor = async () => {
    if (!newVendor.vendorId) return;
    try {
      await itemService.addVendor(item.id, {
        vendorId: Number(newVendor.vendorId),
        vendorPartNumber: newVendor.vendorPartNumber,
        leadTimeDays: newVendor.leadTimeDays,
        unitCost: newVendor.unitCost,
        moq: newVendor.moq
      });
      setAddingVendor(false);
      setNewVendor({ vendorId: "", vendorPartNumber: "", leadTimeDays: 0, unitCost: 0, moq: 0 });
      setVendorSearch("");
      fetchVendors();
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to add vendor.");
    }
  };

  const handleUpdateVendor = async (vendorId: number) => {
    try {
      await itemService.updateVendor(item.id, vendorId, editForm);
      setEditingId(null);
      fetchVendors();
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to update vendor.");
    }
  };

  const handleDeleteVendor = async (vendorId: number) => {
    if (!confirm("Are you sure you want to remove this vendor mapping?")) return;
    try {
      await itemService.removeVendor(item.id, vendorId);
      fetchVendors();
    } catch (err: any) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to delete vendor mapping.");
    }
  };

  if (loading && vendors.length === 0) {
    return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>;
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col min-h-[400px]">
      <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-[#1F192F]">Approved Vendors</h3>
        <button
          onClick={() => setAddingVendor(true)}
          className="flex items-center gap-2 px-4 py-1.5 text-sm font-semibold rounded-lg text-white bg-[#A00000] hover:bg-[#8A0000] transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add Vendor
        </button>
      </div>

      {addingVendor && (
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px] relative">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Search Vendor</label>
            {!newVendor.vendorId ? (
              <>
                <input
                  type="text"
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
                  placeholder="Type vendor name..."
                />
                {vendorSearchLoading && (
                  <p className="absolute right-3 top-9 text-xs text-gray-400">Searching…</p>
                )}
                {!vendorSearchLoading && vendorSearch.trim().length > 0 && vendorResults.length === 0 && (
                  <p className="mt-1 text-xs text-gray-500">No vendors match that search.</p>
                )}
                {vendorResults.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {vendorResults.map(v => (
                      <button
                        key={v.id}
                        onClick={() => { setNewVendor({ ...newVendor, vendorId: String(v.id) }); setVendorSearch(v.vendorName || v.name); setVendorResults([]); }}
                        className="w-full text-left px-3 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-center gap-3 transition-colors"
                      >
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-100 flex-shrink-0 flex items-center justify-center border border-gray-200">
                          {v.profilePicture ? (
                            <img src={v.profilePicture} alt={v.vendorName || v.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-gray-500 font-bold text-[10px] uppercase">
                              {(v.vendorName || v.name)?.substring(0, 2) || "V"}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-bold text-gray-900 truncate">{v.vendorName || v.name}</p>
                          {v.company && <p className="text-[11px] font-semibold text-gray-500 truncate">{v.company}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] text-gray-500 truncate">{v.emailAddress || v.phoneNo || "-"}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 h-10 px-3 bg-gray-100 rounded-lg border border-gray-300 text-sm">
                <span className="font-medium text-gray-700 flex-1">{vendorSearch}</span>
                <button onClick={() => { setNewVendor({ ...newVendor, vendorId: "" }); setVendorSearch(""); }} className="text-gray-400 hover:text-red-500">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
          <div className="w-48">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Supplier Part Number</label>
            <input
              type="text"
              value={newVendor.vendorPartNumber}
              onChange={(e) => setNewVendor({ ...newVendor, vendorPartNumber: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
            />
          </div>
          <div className="w-24">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Lead Time</label>
            <input
              type="number"
              min="0"
              value={newVendor.leadTimeDays}
              onChange={(e) => setNewVendor({ ...newVendor, leadTimeDays: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
            />
          </div>
          <div className="w-24">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Unit Cost</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={newVendor.unitCost}
              onChange={(e) => setNewVendor({ ...newVendor, unitCost: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              onClick={handleAddVendor}
              disabled={!newVendor.vendorId}
              className="h-10 px-4 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
            >
              Add
            </button>
            <button
              onClick={() => setAddingVendor(false)}
              className="h-10 px-4 rounded-lg bg-white border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Vendor</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Supplier Part No.</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Lead Time (Days)</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase">MOQ</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Unit Cost</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {vendors.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No vendors mapped to this item.
                </td>
              </tr>
            ) : (
              vendors.map((v: any) => {
                const rowKey = v.vendorId ?? v.id;
                const vendorId = Number(v.vendorId);
                const partNo = v.vendorPartNumber || supplierPartFromNotes(v.notes);
                return (
                <tr key={rowKey} className="border-b border-gray-50 hover:bg-gray-50 group">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center flex-shrink-0">
                        {v.vendor?.profilePicture ? (
                          <img src={v.vendor.profilePicture} alt={v.vendorName || v.vendor?.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-gray-500 font-bold text-[10px] uppercase">
                            {(v.vendorName || v.vendor?.name)?.substring(0, 2) || "V"}
                          </span>
                        )}
                      </div>
                      <span>{v.vendorName || v.vendor?.name || "-"}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {editingId === vendorId ? (
                      <input
                        type="text"
                        value={editForm.vendorPartNumber}
                        onChange={(e) => setEditForm({ ...editForm, vendorPartNumber: e.target.value })}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                    ) : (
                      partNo || "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {editingId === vendorId ? (
                      <input
                        type="number"
                        min="0"
                        value={editForm.leadTimeDays}
                        onChange={(e) => setEditForm({ ...editForm, leadTimeDays: Number(e.target.value) })}
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                    ) : (
                      <span className="font-medium text-gray-800">{v.leadTimeDays ?? "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editingId === vendorId ? (
                      <input
                        type="number"
                        min="0"
                        value={editForm.moq}
                        onChange={(e) => setEditForm({ ...editForm, moq: Number(e.target.value) })}
                        className="w-20 px-2 py-1 text-sm border border-gray-300 rounded text-right"
                      />
                    ) : (
                      v.minimumOrderQuantity ?? v.moq ?? "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editingId === vendorId ? (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editForm.unitCost}
                        onChange={(e) => setEditForm({ ...editForm, unitCost: Number(e.target.value) })}
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded text-right"
                      />
                    ) : (
                      formatItemCurrency(linkUnitCost(v))
                    )}
                  </td>
                  <td className="px-4 py-3 text-right opacity-0 group-hover:opacity-100 transition-opacity">
                    {editingId === vendorId ? (
                      <div className="flex justify-end gap-2">
                        <button onClick={() => handleUpdateVendor(vendorId)} className="text-green-600 hover:bg-green-50 p-1 rounded"><Save className="w-4 h-4" /></button>
                        <button onClick={() => setEditingId(null)} className="text-gray-500 hover:bg-gray-100 p-1 rounded"><X className="w-4 h-4" /></button>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => {
                            setEditingId(vendorId);
                            setEditForm({
                              vendorPartNumber: partNo,
                              leadTimeDays: v.leadTimeDays ?? 0,
                              unitCost: linkUnitCost(v),
                              moq: v.minimumOrderQuantity ?? v.moq ?? 0
                            });
                          }}
                          className="text-gray-400 hover:text-blue-600 p-1"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDeleteVendor(vendorId)} className="text-gray-400 hover:text-red-600 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ); })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
