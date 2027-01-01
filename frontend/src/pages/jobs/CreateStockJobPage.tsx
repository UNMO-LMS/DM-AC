import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Box, ExternalLink, Loader2, Search } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { jobService } from "../../api/jobService";
import { fmtJobCurrency } from "../../lib/jobUtils";
import { getQuotationFieldFillClass } from "../../components/quotations/quotationFieldUtils";
import type { CatalogItem } from "../../types/quotation.types";

export const CreateStockJobPage: React.FC = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(true);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [options, setOptions] = useState<CatalogItem[]>([]);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [costLoading, setCostLoading] = useState(false);
  const [cost, setCost] = useState<{
    materialCost: number;
    laborCost: number;
    totalCost: number;
    hasBom?: boolean;
    hasRouting?: boolean;
  } | null>(null);
  const [creating, setCreating] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchSeqRef = useRef(0);

  const runSearch = useCallback(async (term: string) => {
    const seq = ++searchSeqRef.current;
    setSearching(true);
    try {
      const items = await jobService.searchStockAssemblies(term.trim());
      if (seq === searchSeqRef.current) {
        setOptions(items as CatalogItem[]);
        setHasSearched(true);
      }
    } catch (err: unknown) {
      if (seq !== searchSeqRef.current) return;
      const msg =
        err &&
        typeof err === "object" &&
        "response" in err &&
        (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error((typeof msg === "string" && msg) || "Search failed");
    } finally {
      if (seq === searchSeqRef.current) {
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!dropdownOpen || selected) return;
    const delay = query.trim() ? 300 : 0;
    const t = window.setTimeout(() => void runSearch(query), delay);
    return () => window.clearTimeout(t);
  }, [query, dropdownOpen, selected, runSearch]);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, []);

  useEffect(() => {
    if (!selected?.id) {
      setCost(null);
      return;
    }
    let cancelled = false;
    setCostLoading(true);
    jobService
      .stockCostPreview(selected.id, quantity)
      .then((data) => {
        if (!cancelled) {
          setCost({
            materialCost: Number(data.materialCost || 0),
            laborCost: Number(data.laborCost || 0),
            totalCost: Number(data.totalCost || 0),
            hasBom: data.hasBom,
            hasRouting: data.hasRouting,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setCost(null);
      })
      .finally(() => {
        if (!cancelled) setCostLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id, quantity]);

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selected?.id) {
      toast.error("Select an assembly component.");
      return;
    }
    setCreating(true);
    try {
      const res = await jobService.createStockJob(selected.id, quantity);
      const jobId = res?.job?.id;
      toast.success("Stock job created.");
      if (jobId) navigate(`/jobs/edit/${jobId}`);
      else navigate("/jobs");
    } catch (err: unknown) {
      const msg =
        err &&
        typeof err === "object" &&
        "response" in err &&
        (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error((typeof msg === "string" && msg) || "Could not create stock job.");
    } finally {
      setCreating(false);
    }
  };

  const selectItem = (it: CatalogItem) => {
    setSelected(it);
    setQuery(it.itemName || it.itemTitle || String(it.id));
    setDropdownOpen(false);
  };

  const bomMissing = cost?.hasBom === false || cost?.hasRouting === false;
  const canCreate = Boolean(selected?.id) && !creating && !bomMissing;
  const searchOpen = dropdownOpen && !selected && (options.length > 0 || (hasSearched && !searching));

  return (
    <DashboardLayout hideHeader>
      <form
        id="stock-job-form"
        className="w-full px-3 sm:px-6 pt-3 pb-6 sm:pt-4 max-w-full overflow-x-hidden"
        onSubmit={(e) => void handleCreate(e)}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#e2e8f0]">
          <div className="min-w-0">
            <h1 className="q-page-title">Create stock job</h1>
            <p className="q-page-subtitle mt-0.5 m-0 flex flex-wrap items-center gap-x-1 gap-y-0.5">
              <span>
                Build <span className="q-page-subtitle-em">assembly components</span> for warehouse
                stock — no sales order.
              </span>
              <span className="hidden sm:inline text-[#94a3b8]" aria-hidden>
                ·
              </span>
              <Link
                to="/jobs"
                className="text-[12px] font-medium text-[#64748b] hover:text-[#A00000]"
              >
                ← All jobs
              </Link>
            </p>
          </div>
          <div className="flex items-center justify-start sm:justify-end w-full sm:w-auto">
            <button
              type="submit"
              disabled={!canCreate}
              className="w-full sm:w-auto min-h-[38px] px-6 py-2 text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{creating ? "Creating…" : "Create stock job"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4 min-w-0">
            <section className="q-quotation-card stock-job-assembly-card">
              <div className="q-quotation-card__header">
                <h2 className="q-card-title">Assembly &amp; quantity</h2>
              </div>
              <div className="q-quotation-card__body-wrap">
                <div className="q-quotation-card__body-inner">
                  <div className="q-quotation-card__body space-y-[9px]">
                    <div ref={searchContainerRef}>
                      <div
                        className={`q-field-box relative ${getQuotationFieldFillClass(query)} ${
                          searchOpen ? "q-field-box--open" : ""
                        }`}
                      >
                        <label className="q-field-label" htmlFor="stock-job-assembly-search">
                          Assembly component
                        </label>
                        <input
                          id="stock-job-assembly-search"
                          type="search"
                          value={query}
                          onFocus={() => {
                            if (!selected) setDropdownOpen(true);
                          }}
                          onClick={() => {
                            if (!selected) setDropdownOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              setDropdownOpen(false);
                            }
                          }}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setDropdownOpen(true);
                            if (
                              selected &&
                              e.target.value !== (selected.itemName || selected.itemTitle)
                            ) {
                              setSelected(null);
                            }
                          }}
                          placeholder="Name or item code…"
                          className="w-full q-field-input q-field-input--lg bg-transparent outline-none pr-6"
                          autoFocus
                          autoComplete="off"
                        />
                        <Search
                          data-q-field-affordance
                          className="q-field-search"
                          strokeWidth={2}
                          aria-hidden
                        />
                      </div>
                      {searching ? (
                        <p className="m-0 mt-1 flex items-center gap-1.5 text-[9px] leading-[14px] text-[#6b7280]">
                          <Loader2 className="w-3 h-3 animate-spin" /> Searching catalog…
                        </p>
                      ) : (
                        <p className="m-0 mt-1 text-[9px] leading-[14px] text-[#6b7280]">
                          Assembly Components in Inventory v2 with BOM and routing configured.
                        </p>
                      )}

                      {searchOpen ? (
                        options.length > 0 ? (
                          <ul className="mt-2 border border-[#e2e8f0] rounded-[6px] bg-white divide-y divide-[#f1f5f9] max-h-60 overflow-y-auto m-0 p-0 list-none shadow-sm">
                            {options.map((it) => (
                              <li key={it.id}>
                                <button
                                  type="button"
                                  onClick={() => selectItem(it)}
                                  className="w-full text-left px-3 py-2.5 hover:bg-[#f9fafb] flex items-center gap-3 transition-colors"
                                >
                                  <div className="w-8 h-8 rounded-md bg-[#f3f4f6] flex items-center justify-center shrink-0">
                                    <Box className="w-4 h-4 text-[#6b7280]" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#111827] truncate m-0 text-[11px]">
                                      {it.itemName || it.itemTitle}
                                    </p>
                                    {it.itemSubtitle ? (
                                      <p className="text-[9px] text-[#6b7280] truncate m-0 mt-0.5">
                                        {it.itemSubtitle}
                                      </p>
                                    ) : null}
                                  </div>
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="mt-2 border border-[#e2e8f0] rounded-[6px] bg-white px-3 py-3 text-[11px] text-[#6b7280] shadow-sm">
                            {query.trim()
                              ? `No assembly components matching "${query.trim()}".`
                              : "No assembly components found in Inventory v2."}
                          </div>
                        )
                      ) : null}
                    </div>

                    {selected ? (
                      <div className="rounded-[6px] border border-[#e2e8f0] bg-[#f9fafb] p-3 flex gap-3 items-start">
                        <div className="w-10 h-10 rounded-md bg-white border border-[#e5e7eb] flex items-center justify-center shrink-0">
                          <Box className="w-5 h-5 text-[#9e0b14]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[8px] font-bold uppercase text-[#9e0b14] m-0 tracking-wide">
                            Selected
                          </p>
                          <p className="text-[12px] font-bold text-[#111827] m-0 mt-0.5 truncate">
                            {selected.itemName || selected.itemTitle}
                          </p>
                          {selected.itemSubtitle ? (
                            <p className="text-[10px] text-[#6b7280] m-0 truncate">
                              {selected.itemSubtitle}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-3 mt-1.5">
                            <a
                              href={`/app/items/view/${selected.id}?tab=bom`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#A00000] hover:underline"
                            >
                              Open BOM &amp; routing
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(null);
                                setQuery("");
                                setDropdownOpen(true);
                              }}
                              className="text-[10px] font-semibold text-[#6b7280] hover:text-[#111827]"
                            >
                              Change item
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {selected ? (
                      <div
                        className={`q-field-box relative max-w-[160px] ${getQuotationFieldFillClass(
                          String(quantity)
                        )}`}
                      >
                        <label className="q-field-label" htmlFor="stock-job-qty">
                          Quantity to manufacture
                        </label>
                        <input
                          id="stock-job-qty"
                          type="number"
                          min={1}
                          value={quantity}
                          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                          className="q-field-input w-full font-bold"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="min-w-0 q-quotation-right-rail space-y-4">
            <section className="q-quotation-card q-quotation-card--flush">
              <div className="q-card-header">
                <h2 className="q-card-title-lg m-0">Job summary</h2>
              </div>
              <div className="space-y-2 w-full" style={{ padding: "var(--q-card-body-pad)" }}>
                <div className="flex items-center justify-between gap-3">
                  <span className="q-fin-label">Job type</span>
                  <span className="q-fin-value font-semibold">Stock (SJ-…)</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="q-fin-label">Sales order</span>
                  <span className="q-fin-value text-[#9ca3af]">None</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="q-fin-label">Quantity</span>
                  <span
                    className={`q-fin-value font-semibold ${
                      selected ? "text-[#A00000]" : "text-[#9ca3af]"
                    }`}
                  >
                    {selected ? String(quantity) : "—"}
                  </span>
                </div>
              </div>
            </section>

            <section className="q-quotation-card q-quotation-card--flush">
              <div className="q-card-header">
                <h2 className="q-card-title-lg m-0">Estimated cost</h2>
              </div>
              <div style={{ padding: "var(--q-card-body-pad)" }}>
                {!selected ? (
                  <p className="m-0 text-[9px] leading-[14px] text-[#6b7280]">
                    Select an assembly to preview material and labor.
                  </p>
                ) : costLoading ? (
                  <div className="flex items-center gap-2 text-[9px] text-[#6b7280]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculating…
                  </div>
                ) : cost ? (
                  <div className="space-y-1.5 w-full">
                    <div className="flex justify-between gap-3">
                      <span className="q-fin-label">Material</span>
                      <span className="q-fin-value">{fmtJobCurrency(cost.materialCost)}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="q-fin-label">Labor</span>
                      <span className="q-fin-value">{fmtJobCurrency(cost.laborCost)}</span>
                    </div>
                    <div className="flex justify-between gap-3 border-t border-[#e2e8f0] pt-2 mt-1">
                      <span className="q-fin-label q-fin-label--emphasis font-bold">Total</span>
                      <span className="q-fin-value font-bold">
                        {fmtJobCurrency(cost.totalCost)}
                      </span>
                    </div>
                    {bomMissing ? (
                      <p className="text-[9px] text-amber-900 bg-amber-50 border border-amber-200 rounded-[6px] px-2.5 py-2 m-0 mt-2">
                        BOM or routing is missing on this item. Open the item master and add them
                        before creating the job.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="m-0 text-[9px] leading-[14px] text-[#6b7280]">
                    Cost preview unavailable.
                  </p>
                )}
              </div>
            </section>

            <button
              type="submit"
              disabled={!canCreate}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#8B0000] text-white text-xs font-bold hover:bg-[#730000] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Creating job…
                </>
              ) : (
                "Create stock job"
              )}
            </button>
            <Link
              to="/jobs"
              className="block text-center text-[11px] font-semibold text-[#6b7280] hover:text-[#111827]"
            >
              Cancel
            </Link>
          </div>
        </div>
      </form>
    </DashboardLayout>
  );
};
