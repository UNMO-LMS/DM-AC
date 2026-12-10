import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { lookupDensityByGrade } from "../config/materialDensity";
import {
  buildRoundBarBreakpointQtyTable,
  buildRoundBarQtyTable,
  buildRoundBarHeadlineRecommendation,
  compareRoundBarStockLengths,
  filterRoundBarLengthSiblings,
  findBarsPurchasedBreakpoints,
  findCostedUnitLocalMinima,
  findPhysicalLeftoverMinima,
  highestQtyOnCheapestUnitPlateau,
  roundBarFormulaAtQty,
} from "../utils/bomSuggestion.logic";
import { formatMoney2, formatUnitPrice } from "../utils/materialFormulaCost";

type Props = {
  open: boolean;
  onClose: () => void;
  materialForm: string;
  odMm: number;
  lengthPerPieceMm: number;
  kerfMm: number;
  facingMm: number;
  stockLengthMm: number;
  materialGrade: string;
  pricePerKg: number;
  /** Total pieces of this component required (assembly qty × qty per unit). */
  piecesQty: number;
  alternateLengths?: Array<{
    stockLengthMm: number;
    odMm?: number;
    sizeLabel?: string | null;
  }>;
};

export const MaterialSuggestionPanel: React.FC<Props> = ({
  open,
  onClose,
  materialForm,
  odMm,
  lengthPerPieceMm,
  kerfMm,
  facingMm,
  stockLengthMm,
  materialGrade,
  pricePerKg,
  piecesQty,
  alternateLengths = [],
}) => {
  const [scenarioQty, setScenarioQty] = useState(Math.max(1, Math.round(piecesQty) || 1));

  useEffect(() => {
    setScenarioQty(Math.max(1, Math.round(piecesQty) || 1));
  }, [piecesQty]);

  const density = useMemo(
    () => lookupDensityByGrade(materialGrade) ?? 7.85,
    [materialGrade]
  );

  const base = useMemo(
    () => ({
      odMm,
      lengthPerPieceMm,
      kerfMm,
      facingMm,
      densityGcm3: density,
      pricePerKg,
    }),
    [odMm, lengthPerPieceMm, kerfMm, facingMm, density, pricePerKg]
  );

  const isRound = materialForm === "Round Bar";
  const scanMax = Math.max(scenarioQty + 10, 48);

  const headline = useMemo(() => {
    if (!open || !isRound || !(stockLengthMm > 0) || !(lengthPerPieceMm > 0)) return null;
    return roundBarFormulaAtQty(stockLengthMm, base, scenarioQty);
  }, [open, isRound, stockLengthMm, lengthPerPieceMm, base, scenarioQty]);

  const advice = useMemo(() => {
    if (!open || !isRound || !(stockLengthMm > 0)) return null;
    return buildRoundBarHeadlineRecommendation(stockLengthMm, base, scenarioQty, scanMax);
  }, [open, isRound, stockLengthMm, base, scenarioQty, scanMax]);

  const qtyTable = useMemo(() => {
    if (!open || !isRound || !(stockLengthMm > 0)) return [];
    return buildRoundBarBreakpointQtyTable(stockLengthMm, base, scenarioQty, scanMax, 25);
  }, [open, isRound, stockLengthMm, base, scenarioQty, scanMax]);

  const metricQtys = useMemo(() => {
    if (!open || !isRound) return null;
    const fullTable = buildRoundBarQtyTable(stockLengthMm, base, scanMax);
    const plateau = highestQtyOnCheapestUnitPlateau(fullTable, scanMax);
    return {
      costed: findCostedUnitLocalMinima(stockLengthMm, base, scanMax),
      physical: findPhysicalLeftoverMinima(stockLengthMm, base, scanMax),
      bars: findBarsPurchasedBreakpoints(stockLengthMm, base, scanMax),
      plateau,
    };
  }, [open, isRound, stockLengthMm, base, scanMax]);

  const lengthCompare = useMemo(() => {
    if (!open || !isRound) return [];
    const siblings = filterRoundBarLengthSiblings(alternateLengths, odMm);
    const lengths = [
      { stockLengthMm, odMm, sizeLabel: "Current" },
      ...siblings.filter((a) => a.stockLengthMm !== stockLengthMm),
    ];
    return compareRoundBarStockLengths(lengths, base, scenarioQty);
  }, [open, isRound, stockLengthMm, odMm, alternateLengths, base, scenarioQty]);

  if (!open) return null;

  if (!isRound) {
    return (
      <div className="mt-2 p-4 border border-amber-200 bg-amber-50/80 rounded-xl text-sm text-amber-900">
        <div className="flex justify-between items-start gap-2">
          <p>Suggestions for <strong>{materialForm}</strong> are coming soon. Use Formula for costing.</p>
          <button type="button" onClick={onClose} className="p-1 text-gray-500 hover:text-gray-800" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 p-4 border border-sky-200 bg-sky-50/50 rounded-xl space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-sky-950">Suggestion (advice only — does not change BOM)</p>
        <button type="button" onClick={onClose} className="p-1 text-gray-500 hover:text-gray-800" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-gray-600">
        Assumes all material is purchased for this job (on-hand stock is not used).
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-gray-600">
          Pieces (this component)
          <input
            type="number"
            min={1}
            className="ml-2 w-24 h-9 px-2 border border-gray-300 rounded-lg"
            value={scenarioQty}
            onChange={(e) => setScenarioQty(Math.max(1, Number(e.target.value) || 1))}
          />
        </label>
        {headline && !headline.blocked && (
          <span className="text-xs text-gray-700">
            {headline.scrap.piecesPerBar} pcs/bar · leftover last bar{" "}
            {headline.scrap.leftoverLastBarMm} mm · unit {formatUnitPrice(headline.unitPrice)}
          </span>
        )}
      </div>

      {advice && (
        <div className="rounded-lg border border-sky-100 bg-white/80 px-3 py-2 space-y-1">
          <p className="text-xs font-semibold text-sky-950">{advice.headline}</p>
          {advice.supportingLines.map((line) => (
            <p key={line} className="text-xs text-gray-700">{line}</p>
          ))}
          {advice.belowRequestedInfo.map((line) => (
            <p key={line} className="text-xs text-gray-500 italic">{line}</p>
          ))}
          {advice.metrics.length > 0 && (
            <ul className="text-xs text-gray-600 list-disc pl-4 pt-1 space-y-0.5">
              {advice.metrics.map((m) => (
                <li key={m.kind}>
                  <span className="font-medium">{m.label}:</span> {m.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {metricQtys && (
        <div className="text-xs text-gray-700 space-y-1">
          <p>
            <span className="font-medium">Costed unit minima:</span>{" "}
            {metricQtys.costed.slice(0, 6).join(", ") || "—"}
            {metricQtys.plateau > 0 && (
              <span className="text-gray-600"> · free up to qty {metricQtys.plateau} on cheapest plateau</span>
            )}
          </p>
          <p>
            <span className="font-medium">Physical leftover minima:</span>{" "}
            {metricQtys.physical.slice(0, 6).join(", ") || "—"}
          </p>
          <p>
            <span className="font-medium">Bar-count steps:</span>{" "}
            {metricQtys.bars.slice(0, 8).join(", ")}
            {metricQtys.bars.length > 8 ? "…" : ""}
          </p>
        </div>
      )}

      {lengthCompare.length > 1 && (
        <div>
          <p className="text-xs font-semibold text-gray-800 mb-1">
            Compare bar lengths (same Ø) @ {scenarioQty} pieces
          </p>
          <table className="w-full text-xs border border-gray-200 rounded-lg overflow-hidden bg-white">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-2 py-1 text-left">Stock L</th>
                <th className="px-2 py-1 text-right">P/bar</th>
                <th className="px-2 py-1 text-right">Bars</th>
                <th className="px-2 py-1 text-right">Scrap £</th>
                <th className="px-2 py-1 text-right">Unit £</th>
              </tr>
            </thead>
            <tbody>
              {lengthCompare.map((row) => (
                <tr key={`${row.stockLengthMm}-${row.odMm}`} className="border-t border-gray-100">
                  <td className="px-2 py-1">{row.sizeLabel || `${row.stockLengthMm} mm`}</td>
                  <td className="px-2 py-1 text-right">{row.piecesPerBar}</td>
                  <td className="px-2 py-1 text-right">{row.bars}</td>
                  <td className="px-2 py-1 text-right">{formatMoney2(row.scrapCost)}</td>
                  <td className="px-2 py-0.5 text-right font-medium">{formatUnitPrice(row.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="max-h-48 overflow-auto">
        <table className="w-full text-xs border border-gray-200 rounded-lg overflow-hidden bg-white">
          <thead className="bg-gray-50 sticky top-0">
            <tr>
              <th className="px-2 py-1 text-left">Qty</th>
              <th className="px-2 py-1 text-right">Bars</th>
              <th className="px-2 py-1 text-right">Scrap mm</th>
              <th className="px-2 py-1 text-left">Note</th>
              <th className="px-2 py-1 text-right">Line £</th>
              <th className="px-2 py-1 text-right">Unit £</th>
            </tr>
          </thead>
          <tbody>
            {qtyTable.map((row) => (
              <tr
                key={row.qty}
                className={`border-t border-gray-100 ${row.qty === scenarioQty ? "bg-sky-100/60" : ""}`}
              >
                <td className="px-2 py-0.5">{row.qty}</td>
                <td className="px-2 py-0.5 text-right">{row.bars}</td>
                <td className="px-2 py-0.5 text-right">{row.scrapLengthMm.toFixed(0)}</td>
                <td className="px-2 py-0.5 capitalize">{row.classification}</td>
                <td className="px-2 py-0.5 text-right">{formatMoney2(row.lineCost)}</td>
                <td className="px-2 py-0.5 text-right">{formatUnitPrice(row.unitPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
