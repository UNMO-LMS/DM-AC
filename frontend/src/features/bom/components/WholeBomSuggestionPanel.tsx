import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { bomService, type WholeBomLineCoverageRow } from "../../../api/bomService";
import { formatItemCurrency } from "../../../lib/itemDetailUtils";

type SuggestionResponse = Awaited<ReturnType<typeof bomService.postWholeBomSuggestion>>;

type Props = {
  itemId: number;
  assemblyQty: number;
  onAssemblyQtyChange: (qty: number) => void;
};

export const WholeBomSuggestionPanel: React.FC<Props> = ({
  itemId,
  assemblyQty,
  onAssemblyQtyChange,
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [draftQty, setDraftQty] = useState(String(assemblyQty));
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SuggestionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linesOpen, setLinesOpen] = useState(false);

  useEffect(() => {
    setDraftQty(String(assemblyQty));
  }, [assemblyQty]);

  useEffect(() => {
    if (!panelOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const qty = Math.max(1, Math.min(500, Math.round(Number(draftQty) || assemblyQty) || 1));
      setLoading(true);
      setError(null);
      try {
        const res = await bomService.postWholeBomSuggestion(itemId, qty);
        if (!cancelled) setData(res);
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.response?.data?.message || "Could not load suggestion");
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [panelOpen, itemId, draftQty, assemblyQty]);

  const requested = data?.requested;
  const tableRows = data?.breakpoints ?? [];
  const scrapRows = useMemo(() => data?.scrapRanking ?? [], [data]);
  const coverage = data?.lineCoverage ?? [];

  const applyQty = () => {
    const qty = Math.max(1, Math.min(500, Math.round(Number(draftQty) || 1)));
    onAssemblyQtyChange(qty);
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case "analysed":
        return "Analysed";
      case "catalog_price_only":
        return "Catalog price only";
      case "moq_rounded":
        return "MOQ-rounded";
      case "info_only":
        return "Info only";
      case "assembly":
        return "Assembly";
      default:
        return status;
    }
  };

  return (
    <section className="mb-6 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/90 to-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          className="flex items-center gap-2 text-sm font-bold text-violet-950 text-left"
          onClick={() => setPanelOpen((o) => !o)}
          aria-expanded={panelOpen}
        >
          {panelOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          Suggestion — whole BOM
        </button>
        {panelOpen && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-violet-900 whitespace-nowrap">
              Assemblies
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={draftQty}
              onChange={(e) => setDraftQty(e.target.value)}
              onBlur={applyQty}
              className="w-24 border border-violet-200 rounded-lg px-2 py-1.5 text-sm"
            />
            {loading && <Loader2 className="w-4 h-4 animate-spin text-violet-600" />}
          </div>
        )}
      </div>

      {panelOpen && (
        <>
          <p className="text-xs text-violet-800/80 mt-2">
            Advisory only — does not change the BOM, quotes or orders.
          </p>
          {data?.stockIgnoredNote && (
            <p className="text-[11px] text-violet-700 mt-1">{data.stockIgnoredNote}</p>
          )}

          {error && <p className="text-sm text-red-700 mt-3">{error}</p>}

          {requested && !error && (
            <>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="rounded-xl bg-white/80 border border-violet-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-violet-600 font-semibold">
                    Total BOM cost
                  </div>
                  <div className="font-bold text-violet-950">
                    {formatItemCurrency(requested.totalCost)}
                  </div>
                  <div className="text-[10px] text-violet-700 mt-0.5">
                    Analysed {formatItemCurrency(requested.analysedTotal ?? data.costSplit?.analysedTotal ?? 0)} ·
                    Catalog {formatItemCurrency(requested.catalogPricedTotal ?? data.costSplit?.catalogPricedTotal ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 border border-violet-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-violet-600 font-semibold">
                    Per assembly
                  </div>
                  <div className="font-bold text-violet-950">
                    {formatItemCurrency(requested.unitCost)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 border border-violet-100 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-violet-600 font-semibold">
                    Bars / sheets / billets
                  </div>
                  <div className="font-bold text-violet-950">{requested.barsAndSheetsToBuy}</div>
                </div>
                <div className="rounded-xl bg-white/80 border border-violet-100 px-3 py-2 col-span-2 sm:col-span-1">
                  <div className="text-[10px] uppercase tracking-wide text-violet-600 font-semibold">
                    Scrap models
                  </div>
                  <div className="text-xs text-violet-900">
                    {(data.formsWithScrapModel ?? []).join(", ") || "—"}
                  </div>
                </div>
              </div>

              {coverage.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <h4 className="text-xs font-bold text-violet-900 uppercase tracking-wide mb-2">
                    Line coverage
                  </h4>
                  <table className="min-w-full text-xs border border-violet-100 rounded-lg overflow-hidden">
                    <thead className="bg-violet-100/60 text-violet-900">
                      <tr>
                        <th className="px-2 py-2 text-left">Line</th>
                        <th className="px-2 py-2 text-left">Status</th>
                        <th className="px-2 py-2 text-left">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {coverage.map((row: WholeBomLineCoverageRow) => (
                        <tr key={row.lineKey} className="bg-white border-t border-violet-50">
                          <td className="px-2 py-1.5">{row.label}</td>
                          <td className="px-2 py-1.5">{statusLabel(row.status)}</td>
                          <td className="px-2 py-1.5 text-violet-800">{row.hint}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {data.recommendations && (
                <div className="mt-4 rounded-xl border border-violet-100 bg-white/70 px-3 py-3 text-sm text-violet-950">
                  <p className="font-semibold">{data.recommendations.headline}</p>
                  {data.recommendations.supportingLines.map((line) => (
                    <p key={line} className="text-xs text-violet-800 mt-1">{line}</p>
                  ))}
                </div>
              )}

              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-xs border border-violet-100 rounded-lg overflow-hidden">
                  <thead className="bg-violet-100/60 text-violet-900">
                    <tr>
                      <th className="px-2 py-2 text-left">Assemblies</th>
                      <th className="px-2 py-2 text-right">Total</th>
                      <th className="px-2 py-2 text-right">Unit</th>
                      <th className="px-2 py-2 text-right">Bars / sheets / billets</th>
                      <th className="px-2 py-2 text-right">Costed scrap</th>
                      <th className="px-2 py-2 text-right">Physical leftover</th>
                      <th className="px-2 py-2 text-right">Cash outlay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((row) => (
                      <tr
                        key={row.assemblyQty}
                        className={
                          row.assemblyQty === requested.assemblyQty
                            ? "bg-violet-50 font-semibold"
                            : "bg-white"
                        }
                      >
                        <td className="px-2 py-1.5 border-t border-violet-50">{row.assemblyQty}</td>
                        <td className="px-2 py-1.5 border-t border-violet-50 text-right">
                          {formatItemCurrency(row.totalCost)}
                        </td>
                        <td className="px-2 py-1.5 border-t border-violet-50 text-right">
                          {formatItemCurrency(row.unitCost)}
                        </td>
                        <td className="px-2 py-1.5 border-t border-violet-50 text-right">
                          {row.barsAndSheetsToBuy}
                        </td>
                        <td className="px-2 py-1.5 border-t border-violet-50 text-right">
                          {formatItemCurrency(row.totalCostedScrap ?? 0)}
                        </td>
                        <td className="px-2 py-1.5 border-t border-violet-50 text-right">
                          {row.totalPhysicalLeftover ?? 0} mm
                        </td>
                        <td className="px-2 py-1.5 border-t border-violet-50 text-right">
                          {formatItemCurrency(row.totalCashOutlay ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                className="mt-3 flex items-center gap-1 text-xs font-semibold text-violet-800"
                onClick={() => setLinesOpen((o) => !o)}
              >
                {linesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                Per-line detail at requested quantity
              </button>
              {linesOpen && (
                <div className="mt-2 space-y-2">
                  {requested.lineEvals.map((line) => (
                    <div
                      key={line.lineKey}
                      className="rounded-lg border border-violet-100 bg-white px-3 py-2 text-xs"
                    >
                      <div className="font-semibold text-violet-950">
                        {line.label}
                        {line.role === "tooling" && (
                          <span className="ml-2 text-violet-600 font-normal">(info only)</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-1 text-violet-900">
                        <span>Pieces: {line.pieces}</span>
                        <span>
                          {line.stockUnitLabel}: {line.stockUnits}
                        </span>
                        <span>
                          Physical leftover: {line.physicalLeftover} {line.physicalLeftoverUnit}
                        </span>
                        <span>Costed scrap: {formatItemCurrency(line.costedScrap)}</span>
                        <span>Cash outlay: {formatItemCurrency(line.cashOutlay)}</span>
                        {line.consumableSurplus > 0 && (
                          <span>Surplus to stock: {line.consumableSurplus} pcs</span>
                        )}
                        <span>Line cost: {formatItemCurrency(line.lineCost)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {scrapRows.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-xs font-bold text-violet-900 uppercase tracking-wide">
                    Scrap ranking (raw material only)
                  </h4>
                  <ul className="mt-1 text-xs text-violet-900 space-y-1">
                    {scrapRows.map((r) => (
                      <li key={r.lineKey}>
                        {r.label} — {formatItemCurrency(r.costedScrap)} at {r.assemblyQty} assemblies (
                        {r.pieces} pieces)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
};
