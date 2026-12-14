import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, FileCheck2, Plus } from "lucide-react";
import { contractService } from "../../api/contractService";
import type { Contract } from "../../types/contract.types";
import type { QuotationLineItem } from "../../types/quotation.types";
import {
  contractReviewLineStatus,
  findContractForLine,
  openNewContractReviewTab,
  quotationLinePartLabel,
} from "../../lib/quotationContractReview";

type Props = {
  quotationId: number;
  customerName: string;
  items: QuotationLineItem[];
  selectedItemKey?: string | null;
};

function statusBadge(status: ReturnType<typeof contractReviewLineStatus>) {
  switch (status) {
    case "approved":
      return (
        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
          Approved
        </span>
      );
    case "rejected":
      return (
        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-red-50 text-red-800 border border-red-200">
          Rejected
        </span>
      );
    case "pending":
      return (
        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
          Pending
        </span>
      );
    default:
      return (
        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
          Not started
        </span>
      );
  }
}

export const QuotationContractReviewPanel: React.FC<Props> = ({
  quotationId,
  customerName,
  items,
  selectedItemKey,
}) => {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const list = await contractService.listByQuotation(quotationId);
      setContracts(list);
    } catch {
      setContracts([]);
    } finally {
      setLoading(false);
    }
  }, [quotationId]);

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
    return items
      .map((item) => {
        const partLabel = quotationLinePartLabel(item);
        if (!partLabel) return null;
        const contract = findContractForLine(contracts, partLabel);
        const status = contractReviewLineStatus(contract);
        return {
          key: String(item.key),
          partLabel,
          contract,
          status,
        };
      })
      .filter(Boolean) as Array<{
      key: string;
      partLabel: string;
      contract?: Contract;
      status: ReturnType<typeof contractReviewLineStatus>;
    }>;
  }, [items, contracts]);

  if (!items.length) {
    return null;
  }

  return (
    <div
      id="qsec-contract-review"
      className="bg-white border border-[#e6e4e2] rounded-[20px] p-4"
    >
      <div className="flex items-start gap-2 mb-3">
        <FileCheck2 className="w-4 h-4 text-[#A00000] shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-bold text-[#1c1c1e] m-0 leading-snug">Contract Review</h3>
          <p className="text-[11px] text-[#6b6b70] m-0 mt-0.5">
            One review per line item. Opens in a new tab — no pop-ups on save.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          className="text-[11px] font-semibold text-[#A00000] hover:underline shrink-0"
        >
          Refresh
        </button>
      </div>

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
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold text-gray-900 truncate m-0" title={line.partLabel}>
                      {line.partLabel}
                    </p>
                    <div className="mt-1.5">{statusBadge(line.status)}</div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    {line.contract ? (
                      <a
                        href={`/app/contracts/edit/${line.contract.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold border border-gray-200 bg-white text-gray-800 hover:border-[#A00000]/30"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openNewContractReviewTab({
                            quotationId,
                            partNo: line.partLabel,
                            customerName,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-[#A00000] text-white hover:bg-[#800000]"
                      >
                        <Plus className="w-3 h-3" />
                        Create
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
