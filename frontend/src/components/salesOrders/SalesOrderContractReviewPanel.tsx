import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, FileCheck2, FileText, Plus, RotateCw } from "lucide-react";
import { contractService } from "../../api/contractService";
import type { Contract } from "../../types/contract.types";
import type { SalesOrderItemDto } from "../../types/salesOrder.types";
import {
  contractReviewLineStatus,
  findContractForSalesOrderLine,
  openNewSalesOrderContractReviewTab,
  salesOrderLineCatalogDescription,
  salesOrderLineDisplayTitle,
  salesOrderLinePartLabel,
} from "../../lib/salesOrderContractReview";
import { CollapsiblePanel } from "../forms/CollapsiblePanel";
import { Button, Tag } from "antd"; /* change54 */

/* change54: compact (card) view ke liye Ant Design status tag */
function contractStatusTag(status: ReturnType<typeof contractReviewLineStatus>) {
  switch (status) {
    case "approved":
      return <Tag color="success" className="m-0">APPROVED</Tag>;
    case "rejected":
      return <Tag color="error" className="m-0">REJECTED</Tag>;
    case "pending":
      return <Tag color="warning" className="m-0">PENDING</Tag>;
    default:
      return <Tag className="m-0">NOT STARTED</Tag>;
  }
}

type GateInfo = {
  state?: string;
  canCreateContractReview?: boolean;
  contractId?: number;
};

type Props = {
  salesOrderId: number;
  customerName: string;
  items: SalesOrderItemDto[];
  selectedItemKey?: string | null;
  linkedQuotationId?: number | null;
  jobGates?: Record<number, GateInfo>;
  onContractsChange?: () => void;
  sectionHelp?: string;
  defaultCollapsed?: boolean;
  variant?: "card" | "sidebar";
};

const statusPill =
  "inline-flex items-center justify-center h-5 min-w-[68px] max-w-[88px] px-2 py-1 rounded-full text-[8px] font-semibold leading-3 tracking-normal";

function statusBadge(
  status: ReturnType<typeof contractReviewLineStatus>,
  compact?: boolean
) {
  if (!compact) {
    switch (status) {
      case "approved":
        return (
          <span className="px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
            APPROVED
          </span>
        );
      case "rejected":
        return (
          <span className="px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-red-50 text-red-700 border border-red-200">
            REJECTED
          </span>
        );
      case "pending":
        return (
          <span className="px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
            PENDING
          </span>
        );
      default:
        return (
          <span className="px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-gray-100 text-gray-600">
            NOT STARTED
          </span>
        );
    }
  }
  switch (status) {
    case "approved":
      return (
        <span className={`${statusPill} bg-emerald-50 text-emerald-700 border border-emerald-200`}>
          APPROVED
        </span>
      );
    case "rejected":
      return (
        <span className={`${statusPill} bg-red-50 text-red-700 border border-red-200`}>
          REJECTED
        </span>
      );
    case "pending":
      return (
        <span className={`${statusPill} bg-amber-50 text-amber-800 border border-amber-200`}>
          PENDING
        </span>
      );
    default:
      return (
        <span className={`${statusPill} bg-[#EEF0F4] text-[#4B5563]`}>NOT STARTED</span>
      );
  }
}

export const SalesOrderContractReviewPanel: React.FC<Props> = ({
  salesOrderId,
  customerName,
  items,
  selectedItemKey,
  linkedQuotationId,
  jobGates = {},
  onContractsChange,
  sectionHelp,
  defaultCollapsed = true,
  variant = "card",
}) => {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const onContractsChangeRef = useRef(onContractsChange);
  onContractsChangeRef.current = onContractsChange;

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!salesOrderId) {
      setContracts([]);
      setLoading(false);
      return;
    }
    if (!opts?.silent) setLoading(true);
    try {
      const list = await contractService.listBySalesOrder(salesOrderId);
      setContracts(list);
    } catch {
      setContracts([]);
    } finally {
      setLoading(false);
    }
  }, [salesOrderId]);

  const refreshAll = useCallback(async () => {
    await load();
    onContractsChangeRef.current?.();
  }, [load]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") load({ silent: true });
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);

  const lines = useMemo(() => {
    const mapped = items
      .filter((item) => item.id)
      .map((item) => {
        const partLabel = salesOrderLinePartLabel(item);
        const lineTitle = salesOrderLineDisplayTitle(item);
        const catalogDescription = salesOrderLineCatalogDescription(item);
        const contract = findContractForSalesOrderLine(contracts, item);
        const status = contractReviewLineStatus(contract);
        const gate = item.id ? jobGates[item.id] : undefined;
        const canCreate =
          gate?.canCreateContractReview !== false && !contract;
        const notCreated = !contract && gate?.canCreateContractReview === false;
        const subtitle =
          catalogDescription ||
          item.itemSubtitle ||
          (partLabel !== lineTitle ? partLabel : "") ||
          "";
        return {
          key: String(item.id),
          itemId: item.id!,
          partLabel,
          lineTitle,
          catalogDescription,
          subtitle,
          contract,
          status,
          canCreate,
          notCreated,
        };
      });

    if (variant === "sidebar" && selectedItemKey != null && selectedItemKey !== "") {
      if (String(selectedItemKey).startsWith("__pending__:")) return [];
      return mapped.filter((line) => String(line.key) === String(selectedItemKey));
    }
    return mapped;
  }, [items, contracts, jobGates, selectedItemKey, variant]);

  const pendingCount = useMemo(() => {
    return lines.filter((l) => l.status !== "approved").length;
  }, [lines]);

  if (!items.length) return null;

  if (variant === "sidebar") {
    if (selectedItemKey != null && selectedItemKey !== "" && lines.length === 0) {
      if (String(selectedItemKey).startsWith("__pending__:")) {
        return (
          <CollapsiblePanel
            id="sosec-contract-review"
            defaultCollapsed={defaultCollapsed}
            icon={<FileCheck2 className="w-4 h-4 text-[#A00000]" />}
            title="Contract Review"
            sectionHelp={sectionHelp}
            collapsedSubtitle="Save line item first"
            bodyClassName="mt-2"
          >
            <p className="text-[12px] text-[#6b6b70] m-0">
              Save the sales order to create this line item — then contract review will be available.
            </p>
          </CollapsiblePanel>
        );
      }
      return null;
    }

    const panelTitle =
      selectedItemKey != null && lines.length === 1
        ? `${lines[0].lineTitle} — Contract`
        : "Contract Review";
    const collapsedSummary =
      lines.length > 0
        ? `${lines.length} line${lines.length === 1 ? "" : "s"}`
        : undefined;

    return (
      <CollapsiblePanel
        id="sosec-contract-review"
        defaultCollapsed={defaultCollapsed}
        icon={<FileCheck2 className="w-4 h-4 text-[#A00000]" />}
        title={panelTitle}
        sectionHelp={sectionHelp}
        collapsedSubtitle={collapsedSummary}
        headerActions={
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="text-[11px] font-semibold text-[#A00000] hover:underline shrink-0"
          >
            Refresh
          </button>
        }
        bodyClassName="mt-2"
      >
        {loading ? (
          <p className="text-[12px] text-gray-400 py-3 text-center">Loading…</p>
        ) : (
          <ul className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
            {lines.map((line) => {
              const selected = selectedItemKey != null && String(selectedItemKey) === line.key;
              return (
                <li
                  key={line.key}
                  className={`rounded-xl border px-3 py-2.5 transition-colors ${
                    selected ? "border-[#A00000]/40 bg-[#fdf6f6]" : "border-[#e6e4e2] bg-[#fafafa]"
                  }`}
                >
                  <div className={`flex justify-between gap-2 ${line.notCreated ? "items-center" : "items-start"}`}>
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold text-gray-900 truncate m-0" title={line.lineTitle}>
                        {line.lineTitle}
                      </p>
                      {line.catalogDescription ? (
                        <p
                          className="text-[11px] text-gray-500 line-clamp-2 m-0 mt-1 leading-snug"
                          title={line.catalogDescription}
                        >
                          {line.catalogDescription}
                        </p>
                      ) : null}
                      {!line.notCreated ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {statusBadge(line.status)}
                          {line.contract?.contractNo ? (
                            <span className="text-[10px] font-semibold text-gray-500">
                              {line.contract.contractNo}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      {line.notCreated ? (
                        <span className="text-[12px] font-bold text-[#A00000] px-1">Not Created</span>
                      ) : line.contract ? (
                        <a
                          href={`/app/contracts/edit/${line.contract.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold border border-gray-200 bg-white text-gray-800 hover:border-[#A00000]/30"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open
                        </a>
                      ) : line.canCreate ? (
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            openNewSalesOrderContractReviewTab({
                              salesOrderId,
                              salesOrderItemId: line.itemId,
                              partNo: line.partLabel,
                              customerName,
                              quotationId: linkedQuotationId ?? undefined,
                            });
                          }}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-[#A00000] text-white hover:bg-[#800000]"
                        >
                          <Plus className="w-3 h-3" />
                          Create
                        </button>
                      ) : (
                        <span className="text-[10px] text-gray-400 text-center px-1">N/A</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CollapsiblePanel>
    );
  }

  return (
    <div
      id="sosec-contract-review"
      data-tutorial="sosec-contract-review"
      className="so-contract-review so-associated-jobs q-quotation-card q-quotation-card--flush"
    >
      <div className="so-associated-jobs__header">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="q-card-title-lg so-associated-jobs__title">Contract Review</h2>
          {pendingCount > 0 ? <Tag className="m-0 shrink-0">{pendingCount} Pending</Tag> : null}
        </div>
        <Button
          type="text"
          size="small"
          onClick={() => void refreshAll()}
          title="Refresh contract list"
          aria-label="Refresh contract list"
          icon={<RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />}
        />
      </div>

      {loading && lines.length === 0 ? (
        <div className="py-6 flex justify-center items-center">
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#E5E7EB] border-t-[#9E0B14]" />
        </div>
      ) : lines.length === 0 ? (
        <p className="so-contract-review__empty">No line items for contract review.</p>
      ) : (
        <ul className="so-contract-review__list">
          {lines.map((line) => (
            <li key={line.key} className="so-contract-review__row">
              <div className="so-contract-review__main">
                <div className="so-contract-review__icon">
                  <FileText className="w-4 h-4 text-[#9E0B14]" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="so-contract-review__title" title={line.lineTitle}>
                    {line.lineTitle}
                  </p>
                  {line.subtitle ? (
                    <p className="so-contract-review__sub" title={line.subtitle}>
                      {line.subtitle}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="so-contract-review__actions">
                {line.notCreated ? <Tag className="m-0">NOT CREATED</Tag> : contractStatusTag(line.status)}

                {line.notCreated ? null : line.contract ? (
                  <Button
                    href={`/app/contracts/edit/${line.contract.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    icon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    Open
                  </Button>
                ) : line.canCreate ? (
                  <Button
                    type="primary"
                    icon={<Plus className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    onClick={(e) => {
                      e.stopPropagation();
                      openNewSalesOrderContractReviewTab({
                        salesOrderId,
                        salesOrderItemId: line.itemId,
                        partNo: line.partLabel,
                        customerName,
                        quotationId: linkedQuotationId ?? undefined,
                      });
                    }}
                  >
                    Create
                  </Button>
                ) : (
                  <span className="so-contract-review__na">N/A</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
