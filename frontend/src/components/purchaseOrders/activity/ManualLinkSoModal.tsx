import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Search, Link2, ShoppingCart, Settings, Loader2, ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { salesOrderService } from "../../../api/salesOrderService";
import { purchaseOrderService } from "../../../api/purchaseOrderService";

interface SalesOrderOption {
  id: number;
  sales_order_number?: string;
  customer_name?: string;
  status?: string;
}

interface JobOption {
  id: number;
  job_number?: string;
  item_title?: string;
  item_description?: string;
  status?: string;
}

type LinkTarget = "salesOrder" | "job";

interface Props {
  poId: number;
  onClose: () => void;
  onLinked: (result: {
    salesOrder?: { id: number; sales_order_number?: string } | null;
    jobId?: number | null;
  }) => void;
  currentSoId?: number | null;
  currentSoNumber?: string | null;
  currentJobId?: number | null;
}

function soLabel(so: SalesOrderOption) {
  return so.sales_order_number || `SO-${so.id}`;
}

export function ManualLinkSoModal({
  poId,
  onClose,
  onLinked,
  currentSoId,
  currentSoNumber,
  currentJobId,
}: Props) {
  const [target, setTarget] = useState<LinkTarget>("salesOrder");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [salesOrders, setSalesOrders] = useState<SalesOrderOption[]>([]);
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [selectedSO, setSelectedSO] = useState<SalesOrderOption | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobOption | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    salesOrderService
      .getAll()
      .then((data) => {
        if (cancelled) return;
        const list = ((data as any[]) || []).map((o) => ({
          id: Number(o.id),
          sales_order_number: o.sales_order_number || o.salesOrderNumber,
          customer_name: o.customer_name || o.customerName || o.customer?.customerName,
          status: o.status,
        }));
        setSalesOrders(list);
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to load sales orders");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedSO) {
      setJobs([]);
      setSelectedJob(null);
      return;
    }
    let cancelled = false;
    setJobsLoading(true);
    salesOrderService
      .listJobs(selectedSO.id)
      .then((js) => {
        if (cancelled) return;
        setJobs(
          ((js as any[]) || []).map((j) => ({
            id: Number(j.id),
            job_number: j.job_number || j.jobNumber,
            item_title: j.item_title || j.itemTitle,
            item_description: j.item_description || j.itemDescription,
            status: j.status,
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setJobs([]);
      })
      .finally(() => {
        if (!cancelled) setJobsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSO]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const filteredSOs = salesOrders.filter((so) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      soLabel(so).toLowerCase().includes(q) ||
      (so.customer_name || "").toLowerCase().includes(q) ||
      String(so.id).includes(q)
    );
  });

  const filteredJobs = jobs.filter((j) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      String(j.id).includes(q) ||
      (j.job_number || "").toLowerCase().includes(q) ||
      (j.item_title || "").toLowerCase().includes(q) ||
      (j.item_description || "").toLowerCase().includes(q)
    );
  });

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {};
      if (target === "salesOrder" && selectedSO) {
        payload.sales_order_id = selectedSO.id;
        payload.sales_order_item_job_id = null;
      } else if (target === "job" && selectedJob && selectedSO) {
        payload.sales_order_id = selectedSO.id;
        payload.sales_order_item_job_id = selectedJob.id;
      }
      await purchaseOrderService.update(poId, payload);
      toast.success(
        target === "job"
          ? `Linked to Job #${selectedJob!.id}`
          : `Linked to ${soLabel(selectedSO!)}`
      );
      onLinked({
        salesOrder: selectedSO
          ? { id: selectedSO.id, sales_order_number: soLabel(selectedSO) }
          : undefined,
        jobId: selectedJob ? selectedJob.id : target === "salesOrder" ? null : undefined,
      });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save linkage.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnlinkSO = async () => {
    if (!currentSoId) return;
    setSaving(true);
    try {
      await purchaseOrderService.update(poId, { sales_order_id: null, sales_order_item_job_id: null });
      toast.success("Sales order unlinked");
      onLinked({ salesOrder: null, jobId: null });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to unlink.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnlinkJob = async () => {
    if (!currentJobId) return;
    setSaving(true);
    try {
      await purchaseOrderService.update(poId, { sales_order_item_job_id: null });
      toast.success("Job unlinked");
      onLinked({ jobId: null });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to unlink job.");
    } finally {
      setSaving(false);
    }
  };

  const canSave =
    (target === "salesOrder" && selectedSO != null) ||
    (target === "job" && selectedSO != null && selectedJob != null);

  const modal = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-[24px] shadow-2xl w-full max-w-[540px] flex flex-col overflow-hidden my-auto relative z-[100000]"
        style={{ maxHeight: "85vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#fdecec] flex items-center justify-center">
              <Link2 className="w-4 h-4 text-[#A00000]" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">Link to Sales Order / Job</h2>
              <p className="text-[12px] text-gray-400">Manually link this PO to an existing SO or job</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {(currentSoId || currentJobId) && (
          <div className="px-6 py-3 bg-amber-50 border-b border-amber-100 flex flex-wrap gap-2 items-center">
            <span className="text-xs font-semibold text-amber-700">Currently linked:</span>
            {currentSoId && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-amber-200 text-xs font-semibold text-amber-800">
                <ShoppingCart className="w-3 h-3" />{" "}
                {currentSoNumber?.trim() || `SO #${currentSoId}`}
                <button
                  type="button"
                  onClick={handleUnlinkSO}
                  disabled={saving}
                  className="ml-1 text-red-500 hover:text-red-700"
                  title="Unlink"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {currentJobId && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-amber-200 text-xs font-semibold text-amber-800">
                <Settings className="w-3 h-3" /> Job #{currentJobId}
                <button
                  type="button"
                  onClick={handleUnlinkJob}
                  disabled={saving}
                  className="ml-1 text-red-500 hover:text-red-700"
                  title="Unlink job"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        )}

        <div className="px-6 pt-4 pb-2 flex gap-2">
          {(
            [
              { id: "salesOrder" as LinkTarget, label: "Link to Sales Order", icon: ShoppingCart },
              { id: "job" as LinkTarget, label: "Link to Specific Job", icon: Settings },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTarget(id);
                setQuery("");
                setSelectedJob(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
                target === id ? "bg-[#A00000] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col flex-1 min-h-0 px-6 pb-4 overflow-hidden">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 mt-3">
            {target === "job" ? "Step 1 — Select Sales Order" : "Select Sales Order"}
          </p>
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by SO number or customer…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (target === "job") setSelectedJob(null);
              }}
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#A00000] bg-gray-50"
              autoFocus
            />
          </div>
          <div className="overflow-y-auto rounded-xl border border-gray-100" style={{ maxHeight: 200 }}>
            {loading ? (
              <div className="flex items-center justify-center py-8 text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading…
              </div>
            ) : filteredSOs.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">No sales orders found.</p>
            ) : (
              filteredSOs.map((so) => (
                <button
                  key={so.id}
                  type="button"
                  onClick={() => {
                    setSelectedSO(so);
                    setQuery("");
                    setSelectedJob(null);
                  }}
                  className={`w-full text-left flex items-center justify-between px-4 py-3 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors ${
                    selectedSO?.id === so.id ? "bg-[#fdecec]" : ""
                  }`}
                >
                  <div>
                    <span className="font-bold text-gray-900 mr-2">{soLabel(so)}</span>
                    {so.customer_name && <span className="text-gray-500 text-xs">{so.customer_name}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    {so.status && (
                      <span className="text-[10px] font-semibold text-gray-400 uppercase">{so.status}</span>
                    )}
                    {selectedSO?.id === so.id && <ChevronRight className="w-4 h-4 text-[#A00000]" />}
                  </div>
                </button>
              ))
            )}
          </div>

          {target === "job" && selectedSO && (
            <>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 mt-4">
                Step 2 — Select Job from {soLabel(selectedSO)}
              </p>
              <div className="overflow-y-auto rounded-xl border border-gray-100" style={{ maxHeight: 180 }}>
                {jobsLoading ? (
                  <div className="flex items-center justify-center py-8 text-gray-400">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading jobs…
                  </div>
                ) : filteredJobs.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No jobs found for this SO.</p>
                ) : (
                  filteredJobs.map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => setSelectedJob(j)}
                      className={`w-full text-left flex items-center justify-between px-4 py-3 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors ${
                        selectedJob?.id === j.id ? "bg-[#fdecec]" : ""
                      }`}
                    >
                      <div>
                        <span className="font-bold text-gray-900 mr-2">
                          {j.job_number || `Job #${j.id}`}
                        </span>
                        {(j.item_title || j.item_description) && (
                          <span className="text-gray-500 text-xs">{j.item_title || j.item_description}</span>
                        )}
                      </div>
                      {selectedJob?.id === j.id && <ChevronRight className="w-4 h-4 text-[#A00000]" />}
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave || saving}
            onClick={handleSave}
            className="flex items-center gap-2 px-6 py-2 text-sm font-bold bg-[#A00000] text-white rounded-xl hover:bg-[#8A0000] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
            {saving ? "Saving…" : "Save Link"}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
