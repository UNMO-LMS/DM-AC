import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TrendingDown, TrendingUp, Loader2, PoundSterling } from "lucide-react";
import { salesOrderService } from "../../api/salesOrderService";
import { api } from "../../lib/api";
import { CollapsiblePanel } from "../forms/CollapsiblePanel";

const ECONOMICS_HELP =
  "Quoted cost = BOM + routing (same as quotation). Actual labour uses shop-floor run times × machine rates.";

type EconomicsLine = {
  job_id: number;
  job_number?: string | null;
  sales_order_item_id?: number | null;
  item_title?: string | null;
  catalog_item_id?: number | null;
  quantity?: number;
  revenue: number;
  quoted_cost_total?: number | null;
  material_cost_actual?: number;
  labor_cost_actual?: number;
  total_cost_actual?: number;
  margin_actual?: number;
};

const fmt = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);

interface Props {
  orderId: number;
  /** When set, only show economics for this sales-order line item id. */
  selectedItemKey?: string | null;
  useMaterialFormulaPricing?: boolean;
}

export const SalesOrderJobEconomicsPanel: React.FC<Props> = ({
  orderId,
  selectedItemKey = null,
  useMaterialFormulaPricing = false,
}) => {
  const [lines, setLines] = useState<EconomicsLine[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const base = await salesOrderService.getJobEconomics(orderId);
      const enriched: EconomicsLine[] = await Promise.all(
        (base.lines || []).map(async (line) => {
          const row = line as EconomicsLine;
          let quotedCost: number | null = null;
          const catalogId = row.catalog_item_id;
          const qty = Math.max(1, Number(row.quantity || 1));
          if (catalogId) {
            try {
              const res = await api.get(`/api/quotations/item-cost/${catalogId}`, {
                params: {
                  quantity: qty,
                  ...(useMaterialFormulaPricing ? { useMaterialFormulaPricing: "true" } : {}),
                },
              });
              if (res.data?.ok) {
                quotedCost = Number(res.data.totalCost ?? 0);
              }
            } catch {
              quotedCost = null;
            }
          }
          return { ...row, quoted_cost_total: quotedCost };
        })
      );
      setLines(enriched);
    } catch {
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [orderId, useMaterialFormulaPricing]);

  useEffect(() => {
    void load();
  }, [load]);

  const scopedLines = useMemo(() => {
    if (selectedItemKey == null || selectedItemKey === "") return lines;
    const id = Number(selectedItemKey);
    if (!Number.isFinite(id) || id <= 0) return lines;
    return lines.filter((line) => Number(line.sales_order_item_id) === id);
  }, [lines, selectedItemKey]);

  if (loading) {
    return (
      <CollapsiblePanel
        id="sosec-economics"
        defaultCollapsed
        icon={<PoundSterling className="w-4 h-4 text-[#A00000]" />}
        title="Job profit / loss"
        sectionHelp={ECONOMICS_HELP}
        collapsedSubtitle="Loading…"
      >
        <div className="flex items-center gap-2 text-[12px] text-gray-500 py-1">
          <Loader2 className="w-4 h-4 animate-spin" /> Calculating…
        </div>
      </CollapsiblePanel>
    );
  }

  if (scopedLines.length === 0) {
    return null;
  }

  const titleSuffix =
    selectedItemKey != null && scopedLines.length === 1 && scopedLines[0].item_title
      ? ` — ${scopedLines[0].item_title}`
      : "";

  const collapsedSubtitle =
    scopedLines.length === 1
      ? `${scopedLines[0].job_number ? `Job ${scopedLines[0].job_number}` : `Job #${scopedLines[0].job_id}`}`
      : `${scopedLines.length} jobs`;

  return (
    <CollapsiblePanel
      id="sosec-economics"
      defaultCollapsed
      icon={<PoundSterling className="w-4 h-4 text-[#A00000]" />}
      title={`Job profit / loss${titleSuffix}`}
      sectionHelp={ECONOMICS_HELP}
      collapsedSubtitle={collapsedSubtitle}
      bodyClassName="mt-2"
    >
      <div className="space-y-3">
        {scopedLines.map((line) => {
          const revenue = Number(line.revenue || 0);
          const quoted = line.quoted_cost_total != null ? Number(line.quoted_cost_total) : null;
          const actual = Number(line.total_cost_actual || 0);
          const profitQuoted = quoted != null ? revenue - quoted : null;
          const profitActual = Number(line.margin_actual ?? revenue - actual);
          const up = profitActual >= 0;
          return (
            <div
              key={line.job_id}
              className="rounded-xl border border-gray-100 bg-[#fafafa] p-3 text-[12px]"
            >
              <div className="font-bold text-gray-900 truncate">
                {line.job_number ? `Job ${line.job_number}` : `Job #${line.job_id}`}
                {selectedItemKey == null && line.item_title ? ` · ${line.item_title}` : ""}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-gray-600">
                <span>Line revenue</span>
                <span className="text-right font-semibold text-gray-900">{fmt(revenue)}</span>
                {quoted != null && (
                  <>
                    <span>Quoted cost (BOM + routing)</span>
                    <span className="text-right">{fmt(quoted)}</span>
                  </>
                )}
                <span>Actual cost (material + labour)</span>
                <span className="text-right">{fmt(actual)}</span>
                <span className="font-medium text-gray-800">Actual P/L</span>
                <span
                  className={`text-right font-bold flex items-center justify-end gap-1 ${up ? "text-emerald-700" : "text-red-700"}`}
                >
                  {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {fmt(profitActual)}
                </span>
                {profitQuoted != null && (
                  <>
                    <span className="text-gray-500">vs quote (est.)</span>
                    <span className={`text-right ${profitQuoted >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                      {fmt(profitQuoted)}
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </CollapsiblePanel>
  );
};
