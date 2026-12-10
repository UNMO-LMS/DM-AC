import { useEffect, useMemo, useState } from "react";
import { Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { machinistPortalService } from "../../api/machinistPortalService";
import type { MachinistMachine } from "../../types/machinist.types";

type Props = {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
  /** Director / admin on machinist portal — assign immediately, no approval queue */
  directAssign?: boolean;
};

function statusLabel(m: MachinistMachine) {
  if (m.assignmentStatus === "owned") return "Already yours";
  if (m.assignmentStatus === "pending") return "Awaiting approval";
  return null;
}

export function MachinistAddMachineModal({ open, onClose, onAdded, directAssign = false }: Props) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [machines, setMachines] = useState<MachinistMachine[]>([]);
  const [filterText, setFilterText] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showOnlyRequestable, setShowOnlyRequestable] = useState(false);
  const [categoryTab, setCategoryTab] = useState<"all" | "machine" | "process">("all");

  useEffect(() => {
    if (!open) return;
    setFilterText("");
    setSelectedIds([]);
    setShowOnlyRequestable(false);
    setLoading(true);
    machinistPortalService
      .getAvailableMachines()
      .then((list) => setMachines(list))
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to load machines");
        setMachines([]);
      })
      .finally(() => setLoading(false));
  }, [open]);

  const isSubcontractor = (m: MachinistMachine) => {
    const cat = (m.category || "").toLowerCase();
    const type = (m.machineType || "").toLowerCase();
    const name = (m.name || "").toLowerCase();
    const code = (m.code || "").toLowerCase();
    return cat === "subcontractor" || type.includes("subcontractor") || name.includes("subcontractor") || code.startsWith("sub-");
  };

  const validMachines = useMemo(
    () => machines.filter((m) => !isSubcontractor(m)),
    [machines]
  );

  const requestableCount = useMemo(
    () => validMachines.filter((m) => m.selectable !== false && m.assignmentStatus !== "owned" && m.assignmentStatus !== "pending").length,
    [validMachines]
  );

  const filteredMachines = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    return validMachines.filter((m) => {
      const isProcess = m.category?.toLowerCase() === "process" || m.machineType?.toLowerCase().includes("process");
      if (categoryTab === "machine" && isProcess) return false;
      if (categoryTab === "process" && !isProcess) return false;

      const isRequestable =
        m.selectable === true ||
        (!m.assignmentStatus && m.selectable !== false) ||
        m.assignmentStatus === "available";
      if (showOnlyRequestable && !isRequestable) return false;
      if (!query) return true;
      return [m.name, m.code, m.machineType, m.category]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(query));
    });
  }, [validMachines, filterText, showOnlyRequestable, categoryTab]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (selectedIds.length === 0) {
      toast.error("Please select at least one machine");
      return;
    }
    setSubmitting(true);
    try {
      const res = await machinistPortalService.requestMachines(selectedIds);
      if (res?.pending) {
        toast.success(res.message || "Request sent to your line manager for approval");
      } else {
        toast.success(res?.message || "Machine(s) / process(es) added successfully");
      }
      onAdded();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to request machine(s)");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelection = (machine: MachinistMachine) => {
    const canSelect =
      machine.assignmentStatus === "available" ||
      (machine.selectable !== false &&
        machine.assignmentStatus !== "owned" &&
        machine.assignmentStatus !== "pending");
    if (!canSelect) return;
    setSelectedIds((current) =>
      current.includes(machine.id)
        ? current.filter((id) => id !== machine.id)
        : [...current, machine.id]
    );
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40">
      <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl border border-gray-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="text-base font-semibold text-gray-900">
            {directAssign ? "Add Machine / Process" : "Request Machine / Process"}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
          <p className="text-sm text-gray-500">
            {directAssign
              ? "Select machines or processes to add to your shop-floor assignments immediately."
              : "Select machines or processes to request. Your line manager must approve before they are added to your shop-floor assignments."}
          </p>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 text-[#A00000] animate-spin" />
            </div>
          ) : machines.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center">
              No active shop-floor machines or processes found. Ask an admin to add them under Scheduling (category Machine or Process, Active).
            </p>
          ) : (
            <div className="space-y-3">
              {/* Category Tab Toggle (All | Machines | Processes) */}
              <div className="flex p-1 bg-gray-100 rounded-lg text-xs font-semibold text-gray-600">
                <button
                  type="button"
                  onClick={() => setCategoryTab("all")}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${categoryTab === "all" ? "bg-white text-gray-900 shadow-xs" : "hover:text-gray-900"}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryTab("machine")}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${categoryTab === "machine" ? "bg-white text-gray-900 shadow-xs" : "hover:text-gray-900"}`}
                >
                  Machines
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryTab("process")}
                  className={`flex-1 py-1.5 rounded-md transition-colors ${categoryTab === "process" ? "bg-white text-gray-900 shadow-xs" : "hover:text-gray-900"}`}
                >
                  Processes
                </button>
              </div>

              <input
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter by name, type, code, or process..."
                className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-[#A00000]"
              />

              <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showOnlyRequestable}
                  onChange={(e) => setShowOnlyRequestable(e.target.checked)}
                  className="h-3.5 w-3.5 text-[#A00000] border-gray-300 rounded"
                />
                Show only ones I can request
                <span className="text-gray-400">({requestableCount} available)</span>
              </label>

              {filteredMachines.length === 0 ? (
                <p className="text-sm text-gray-400 py-4 text-center">
                  {showOnlyRequestable
                    ? "Nothing left to request — turn off the filter above to see machines already on your account or awaiting approval."
                    : "No machines or processes match your search."}
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-sm">
                  {filteredMachines.map((m) => {
                    const locked =
                      m.assignmentStatus === "owned" || m.assignmentStatus === "pending";
                    const badge = statusLabel(m);
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 ${
                          locked ? "bg-gray-50 cursor-not-allowed opacity-80" : "cursor-pointer hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="text-sm font-semibold text-gray-900 truncate">{m.name}</div>
                            {badge ? (
                              <span
                                className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                                  m.assignmentStatus === "pending"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-gray-200 text-gray-600"
                                }`}
                              >
                                {badge}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-gray-500 truncate">
                            {[
                              m.category === "process" ? "Process" : "Machine",
                              m.machineType,
                              m.code,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={locked}
                          checked={selectedIds.includes(m.id)}
                          onChange={() => toggleSelection(m)}
                          className="h-4 w-4 text-[#A00000] border-gray-300 rounded disabled:opacity-40"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || loading || selectedIds.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A00000] text-white text-sm font-semibold hover:bg-[#800000] disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {directAssign ? "Add" : "Request"}
            {selectedIds.length > 1 ? ` (${selectedIds.length})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
