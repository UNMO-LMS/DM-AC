import React, { useEffect, useMemo, useState } from "react";
import {
  computeRoundBar,
  formatPi,
  formatUnitPrice,
  formatWeightKg,
  isCatalogPricePerKg,
  storeUnitPrice,
} from "../utils/roundBarCost";
import { lookupDensityByGrade } from "../config/materialDensity";

export type RoundBarFormulaSavePayload = {
  length_per_piece_mm: number;
  facing_allowance: number;
  kerf_allowance: number;
  allowance_mm: number;
  density_g_cm3: number;
  price_per_kg: number;
  bar_outer_diameter: number;
  material_grade: string | null;
  stock_length_mm: number | null;
  unit_price: number;
  unit_of_measure: "Pieces";
};

type Props = {
  open: boolean;
  odMm: number;
  stockLengthMm: number;
  materialGrade: string;
  /** Legacy cut_length → Length per piece (prefill only; no auto-reprice until Save) */
  lengthPerPieceMm: number;
  facingMm: number;
  kerfMm: number;
  densityGcm3: number | null;
  /** Saved line-level £/kg (preferred over catalog when present). */
  pricePerKg: number | null;
  catalogPrice: number;
  catalogUom: string | null | undefined;
  onSave: (payload: RoundBarFormulaSavePayload) => void | Promise<void>;
  onCancel: () => void;
  saving?: boolean;
};

function initialPricePerKg(
  saved: number | null | undefined,
  catalogPrice: number,
  catalogUom: string | null | undefined
): string {
  if (saved != null && Number(saved) > 0) return String(saved);
  if (isCatalogPricePerKg(catalogUom) && Number(catalogPrice) > 0) {
    return String(catalogPrice);
  }
  return "";
}

export const RoundBarFormulaPanel: React.FC<Props> = ({
  open,
  odMm,
  stockLengthMm,
  materialGrade,
  lengthPerPieceMm,
  facingMm,
  kerfMm,
  densityGcm3,
  pricePerKg,
  catalogPrice,
  catalogUom,
  onSave,
  onCancel,
  saving,
}) => {
  const allowanceMm = Math.max(0, Number(facingMm) || 0) + Math.max(0, Number(kerfMm) || 0);
  const catalogIsPerKg = isCatalogPricePerKg(catalogUom);

  const [lengthPerPiece, setLengthPerPiece] = useState(String(lengthPerPieceMm || ""));
  const [density, setDensity] = useState(
    densityGcm3 != null && densityGcm3 > 0
      ? String(densityGcm3)
      : lookupDensityByGrade(materialGrade) != null
        ? String(lookupDensityByGrade(materialGrade))
        : ""
  );
  const [pricePerKgStr, setPricePerKgStr] = useState(
    initialPricePerKg(pricePerKg, catalogPrice, catalogUom)
  );

  useEffect(() => {
    if (!open) return;
    setLengthPerPiece(lengthPerPieceMm > 0 ? String(lengthPerPieceMm) : "");
    const fromProp =
      densityGcm3 != null && densityGcm3 > 0 ? densityGcm3 : lookupDensityByGrade(materialGrade);
    setDensity(fromProp != null ? String(fromProp) : "");
    setPricePerKgStr(initialPricePerKg(pricePerKg, catalogPrice, catalogUom));
  }, [open, lengthPerPieceMm, densityGcm3, materialGrade, pricePerKg, catalogPrice, catalogUom]);

  const lengthNum = Math.max(0, parseFloat(lengthPerPiece) || 0);
  const densityNum = Math.max(0, parseFloat(density) || 0);
  const pricePerKgNum = Math.max(0, parseFloat(pricePerKgStr) || 0);
  const od = Math.max(0, Number(odMm) || 0);

  const result = useMemo(
    () =>
      computeRoundBar({
        odMm: od,
        lengthPerPieceMm: lengthNum,
        allowanceMm,
        densityGcm3: densityNum,
        pricePerKg: pricePerKgNum,
      }),
    [od, lengthNum, allowanceMm, densityNum, pricePerKgNum]
  );

  const densityMissing = !(densityNum > 0);
  const lengthMissing = !(lengthNum > 0);
  const odMissing = !(od > 0);
  const priceMissing = !(pricePerKgNum > 0);
  const weightMissing = !(result.weightKg > 0);
  const canSave =
    !densityMissing && !lengthMissing && !odMissing && !priceMissing && !weightMissing;

  if (!open) return null;

  return (
    <div className="mt-3 w-full rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm text-slate-800">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h5 className="text-xs font-bold uppercase tracking-wide text-amber-900">Round Bar Formula</h5>
        <span className="text-[11px] text-slate-500">
          Allowance = facing {facingMm} + kerf {kerfMm} = {allowanceMm} mm
        </span>
      </div>

      <div className="mb-4 rounded-lg border border-amber-100 bg-white/80 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase text-slate-600">Step 1: Cut length</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block text-xs">
            <span className="mb-1 block text-slate-600">Length per piece (mm)</span>
            <input
              type="number"
              min={0}
              step="any"
              value={lengthPerPiece}
              onChange={(e) => setLengthPerPiece(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
            />
          </label>
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">+ Allowance (facing + parting)</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-medium">{allowanceMm} mm</div>
          </div>
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">= Cut length</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
              {result.cutLengthMm} mm
            </div>
          </div>
        </div>
      </div>

      <div className="mb-4 rounded-lg border border-amber-100 bg-white/80 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase text-slate-600">
          Step 2: Weight — π × r² × cut length × density
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">π</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-medium">{formatPi()}</div>
          </div>
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">r (OD ÷ 2)</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-medium">{result.rMm} mm</div>
          </div>
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">Cut length</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-medium">
              {result.cutLengthMm} mm
            </div>
          </div>
          <label className="block text-xs">
            <span className="mb-1 block text-slate-600">Density (g/cm³)</span>
            <input
              type="number"
              min={0}
              step="any"
              value={density}
              onChange={(e) => setDensity(e.target.value)}
              placeholder={densityMissing ? "Required" : undefined}
              className={`w-full rounded-md border px-2 py-1.5 text-sm ${
                densityMissing ? "border-red-300 bg-red-50" : "border-slate-200"
              }`}
            />
          </label>
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">= Weight</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
              {densityMissing ? "—" : `${formatWeightKg(result.weightKg)} kg`}
            </div>
          </div>
        </div>
        {densityMissing && (
          <p className="mt-2 text-[11px] font-medium text-red-700">
            Density required — grade not in lookup table. Enter density to calculate.
          </p>
        )}
      </div>

      <div className="mb-4 rounded-lg border border-amber-100 bg-white/80 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase text-slate-600">Step 3: Price</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">Weight</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-medium">
              {densityMissing ? "—" : `${formatWeightKg(result.weightKg)} kg`}
            </div>
          </div>
          <label className="block text-xs">
            <span className="mb-1 block text-slate-600">× Price per kg (£/kg)</span>
            <input
              type="number"
              min={0}
              step="any"
              value={pricePerKgStr}
              onChange={(e) => setPricePerKgStr(e.target.value)}
              placeholder="e.g. 4.80"
              className={`w-full rounded-md border px-2 py-1.5 text-sm ${
                priceMissing ? "border-amber-300 bg-amber-50/50" : "border-slate-200"
              }`}
            />
            {!catalogIsPerKg && (
              <p className="mt-1 text-[11px] text-slate-500">Enter the vendor&apos;s price per kg</p>
            )}
          </label>
          <div className="text-xs">
            <span className="mb-1 block text-slate-600">= Unit price (£/piece)</span>
            <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold text-slate-900">
              {canSave ? `£${formatUnitPrice(result.unitPrice)}` : "—"}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!canSave || saving}
          onClick={() =>
            onSave({
              length_per_piece_mm: lengthNum,
              facing_allowance: Number(facingMm) || 0,
              kerf_allowance: Number(kerfMm) || 0,
              allowance_mm: allowanceMm,
              density_g_cm3: densityNum,
              price_per_kg: pricePerKgNum,
              bar_outer_diameter: od,
              material_grade: materialGrade || null,
              stock_length_mm: stockLengthMm > 0 ? stockLengthMm : null,
              unit_price: storeUnitPrice(result.unitPrice),
              unit_of_measure: "Pieces",
            })
          }
          className="rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save formula price"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
