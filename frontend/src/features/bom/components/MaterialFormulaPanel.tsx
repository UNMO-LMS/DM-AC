import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_BILLET_CLEANUP_MM,
  DEFAULT_MIN_REUSABLE_MM,
  DEFAULT_SHEET_BORDER_MARGIN_MM,
  DEFAULT_SHEET_KERF_MM,
  DEFAULT_SHEET_SPACING_MM,
  computeBilletFormula,
  computeHexBarFormula,
  computeHollowBarFormula,
  computeRoundBarFormula,
  computeSheetFormula,
  parseThicknessMm,
  hexAreaMm2FromAf,
  parseNumericSectionProfileMm,
  deriveIdFromWall,
  deriveWallFromId,
  formatMoney2,
  formatPi,
  formatUnitPrice,
  formatWeightKg,
  isCatalogPricePerKg,
  isCatalogPricePerPiece,
  storeUnitPrice,
  type PriceBasis,
} from "../utils/materialFormulaCost";
import { lookupDensityByGrade } from "../config/materialDensity";
import summaryIcon from "../../../assets/inventory/summary.svg";
import {
  inv2FieldInputClass,
  inv2GhostButtonClass,
  inv2PrimaryButtonClass,
} from "../../../pages/inventory-v2/inventoryV2Ui";

const LEGACY_FIELD_INPUT =
  "w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm";
const LEGACY_FIELD_INPUT_DISABLED =
  "w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-600";

export type MaterialFormKind = "Round Bar" | "Hollow Bar" | "Billet" | "Hex" | "Sheet";

export type MaterialFormulaSavePayload = {
  form: MaterialFormKind;
  length_per_piece_mm: number;
  part_length_mm?: number;
  part_width_mm?: number;
  part_spacing?: number;
  border_margin?: number;
  parts_per_sheet_override?: number | null;
  facing_allowance: number;
  kerf_allowance: number;
  cleanup_allowance: number;
  allowance_mm: number;
  density_g_cm3: number | null;
  price_per_kg: number | null;
  price_basis: PriceBasis;
  min_reusable_mm: number;
  parts_per_billet: number | null;
  /** Billet only — same field stock demand uses. */
  block_mode?: "discrete" | "cut" | null;
  bar_outer_diameter: number | null;
  bar_inner_diameter: number | null;
  stock_length_mm: number | null;
  billet_x_mm: number | null;
  billet_y_mm: number | null;
  billet_z_mm: number | null;
  section_profile: number | null;
  section_area_mm2: number | null;
  material_grade: string | null;
  /** Sheet only — stored in price_per_kg column for both bases. */
  sheet_price?: number | null;
  base_unit_price: number;
  scrap_cost: number;
  unit_price: number;
  formula_qty: number;
  unit_of_measure: "Pieces";
};

type Props = {
  open: boolean;
  form: MaterialFormKind;
  qty: number;
  odMm: number;
  idMm: number;
  wallMm: number | null;
  stockLengthMm: number;
  materialGrade: string;
  lengthPerPieceMm: number;
  facingMm: number;
  kerfMm: number;
  cleanupMm: number;
  densityGcm3: number | null;
  pricePerKg: number | null;
  priceBasis: PriceBasis;
  minReusableMm: number | null;
  partsPerBillet: number | null;
  billetX: number;
  billetY: number;
  billetZ: number;
  /** discrete forces parts per billet = 1 in pricing. */
  blockMode?: "discrete" | "cut" | string | null;
  /** Hex: item/BOM profile (numeric A/F or descriptive e.g. IPE 100). */
  sectionProfileRaw?: string | number | null;
  sectionAreaMm2?: number | null;
  partLengthMm?: number;
  partWidthMm?: number;
  sheetLengthMm?: number;
  sheetWidthMm?: number;
  thicknessRaw?: string | number | null;
  spacingMm?: number;
  borderMarginMm?: number;
  partsPerSheetOverride?: number | null;
  catalogPrice: number;
  catalogUom: string | null | undefined;
  onSave: (payload: MaterialFormulaSavePayload) => void | Promise<void>;
  onCancel: () => void;
  saving?: boolean;
  /** Items / Inventory v2 BOM — white section card (Figma Formula panel). */
  bomV2Layout?: boolean;
};

function initialPrice(
  form: MaterialFormKind,
  basis: PriceBasis,
  saved: number | null | undefined,
  catalogPrice: number,
  catalogUom: string | null | undefined
): string {
  if (saved != null && Number(saved) > 0) return String(saved);
  if (form === "Billet" && basis === "per_billet") {
    if (isCatalogPricePerPiece(catalogUom) && Number(catalogPrice) > 0) return String(catalogPrice);
    return "";
  }
  if (form === "Sheet" && basis === "per_sheet") {
    if (isCatalogPricePerPiece(catalogUom) && Number(catalogPrice) > 0) return String(catalogPrice);
    return "";
  }
  if (isCatalogPricePerKg(catalogUom) && Number(catalogPrice) > 0) return String(catalogPrice);
  return "";
}

export const MaterialFormulaPanel: React.FC<Props> = (props) => {
  const {
    open,
    form,
    qty,
    odMm,
    idMm,
    wallMm,
    stockLengthMm,
    materialGrade,
    lengthPerPieceMm,
    facingMm,
    kerfMm,
    cleanupMm,
    densityGcm3,
    pricePerKg,
    priceBasis: priceBasisProp,
    minReusableMm,
    partsPerBillet,
    billetX,
    billetY,
    billetZ,
    blockMode = "discrete",
    sectionProfileRaw = null,
    sectionAreaMm2 = null,
    partLengthMm = 0,
    partWidthMm = 0,
    sheetLengthMm = 0,
    sheetWidthMm = 0,
    thicknessRaw = null,
    spacingMm = DEFAULT_SHEET_SPACING_MM,
    borderMarginMm = DEFAULT_SHEET_BORDER_MARGIN_MM,
    partsPerSheetOverride = null,
    catalogPrice,
    catalogUom,
    onSave,
    onCancel,
    saving,
    bomV2Layout = false,
  } = props;

  const fieldInputClass = bomV2Layout ? inv2FieldInputClass : LEGACY_FIELD_INPUT;
  const fieldInputDisabledClass = bomV2Layout
    ? `${inv2FieldInputClass} disabled:!bg-[#EBEBEB] disabled:cursor-not-allowed`
    : LEGACY_FIELD_INPUT_DISABLED;
  const subPanelClass = bomV2Layout
    ? "mb-4 rounded-[12px] border border-[#E4E4E4] bg-[#F9FAFB] p-4"
    : "mb-4 rounded-lg border border-amber-100 bg-white/80 p-3";
  const sheetAllowancePanelClass = bomV2Layout
    ? subPanelClass
    : "mb-4 rounded-lg border border-emerald-100 bg-white/80 p-3";
  const subPanelTitleClass = bomV2Layout
    ? "mb-3 text-xs font-bold text-[#1F192F]"
    : "mb-2 text-[11px] font-bold uppercase text-slate-600";
  const labelClass = bomV2Layout
    ? "mb-1 block text-xs font-semibold text-[#1F192F]"
    : "mb-1 block text-slate-600";
  const hintWarnClass = bomV2Layout ? "text-[#A00000]" : "text-amber-800";
  const warnBannerClass = bomV2Layout ? "text-[11px] font-medium text-[#A00000]" : "mb-3 text-[11px] font-medium text-amber-900";
  const segBtnBase = bomV2Layout
    ? "rounded-[9px] px-3 py-1.5 text-xs font-semibold border"
    : "rounded-lg px-3 py-1.5 text-xs font-semibold border";
  const segBtnActive = bomV2Layout
    ? "bg-[#A00000] text-white border-[#A00000]"
    : "bg-amber-700 text-white border-amber-700";
  const segBtnIdle = bomV2Layout
    ? "bg-white text-[#1F192F] border-[#B3B3B3]"
    : "bg-white text-slate-700 border-slate-300";

  const isBillet = form === "Billet";
  const isHollow = form === "Hollow Bar";
  const isHex = form === "Hex";
  const isSheet = form === "Sheet";
  const barAllowance = isHex
    ? 0
    : Math.max(0, Number(facingMm) || 0) + Math.max(0, Number(kerfMm) || 0);

  const [basis, setBasis] = useState<PriceBasis>(priceBasisProp || "per_kg");
  const [mode, setMode] = useState<"discrete" | "cut">(
    String(blockMode).toLowerCase() === "cut" ? "cut" : "discrete"
  );
  const [lengthPerPiece, setLengthPerPiece] = useState(String(lengthPerPieceMm || ""));
  const [density, setDensity] = useState("");
  const [priceStr, setPriceStr] = useState("");
  const [minReusable, setMinReusable] = useState(String(minReusableMm ?? DEFAULT_MIN_REUSABLE_MM));
  const [partsOverride, setPartsOverride] = useState(
    partsPerBillet != null ? String(partsPerBillet) : ""
  );
  const [cleanupStr, setCleanupStr] = useState(String(DEFAULT_BILLET_CLEANUP_MM));
  const [idStr, setIdStr] = useState(String(idMm || ""));
  const [odStr, setOdStr] = useState(String(odMm || ""));
  const [facingStr, setFacingStr] = useState(String(facingMm ?? 2));
  const [kerfStr, setKerfStr] = useState(String(kerfMm ?? 3));
  const [afStr, setAfStr] = useState("");
  const [sectionAreaStr, setSectionAreaStr] = useState("");
  const [partWidthStr, setPartWidthStr] = useState("");
  const [spacingStr, setSpacingStr] = useState(String(DEFAULT_SHEET_SPACING_MM));
  const [marginStr, setMarginStr] = useState(String(DEFAULT_SHEET_BORDER_MARGIN_MM));
  const [sheetPartsOverride, setSheetPartsOverride] = useState("");

  const catalogAfNumeric = parseNumericSectionProfileMm(sectionProfileRaw);
  const afFormulaDisabled =
    isHex &&
    sectionProfileRaw != null &&
    String(sectionProfileRaw).trim() !== "" &&
    catalogAfNumeric == null;

  useEffect(() => {
    if (!open) return;
    setBasis(
      priceBasisProp ||
        (isBillet ? "per_billet" : isSheet ? "per_sheet" : "per_kg")
    );
    setMode(String(blockMode).toLowerCase() === "cut" ? "cut" : "discrete");
    setLengthPerPiece(
      isSheet
        ? partLengthMm > 0
          ? String(partLengthMm)
          : lengthPerPieceMm > 0
            ? String(lengthPerPieceMm)
            : ""
        : lengthPerPieceMm > 0
          ? String(lengthPerPieceMm)
          : ""
    );
    setPartWidthStr(partWidthMm > 0 ? String(partWidthMm) : "");
    setSpacingStr(String(spacingMm ?? DEFAULT_SHEET_SPACING_MM));
    setMarginStr(String(borderMarginMm ?? DEFAULT_SHEET_BORDER_MARGIN_MM));
    setKerfStr(String(kerfMm ?? DEFAULT_SHEET_KERF_MM));
    setSheetPartsOverride(
      partsPerSheetOverride != null && partsPerSheetOverride > 0
        ? String(partsPerSheetOverride)
        : ""
    );
    const dens =
      densityGcm3 != null && densityGcm3 > 0
        ? densityGcm3
        : lookupDensityByGrade(materialGrade);
    setDensity(dens != null ? String(dens) : "");
    setPriceStr(initialPrice(form, priceBasisProp || "per_kg", pricePerKg, catalogPrice, catalogUom));
    setMinReusable(String(minReusableMm ?? DEFAULT_MIN_REUSABLE_MM));
    setPartsOverride(partsPerBillet != null ? String(partsPerBillet) : "");
    const cleanupFromRow =
      cleanupMm != null && Number(cleanupMm) > 0 ? Number(cleanupMm) : DEFAULT_BILLET_CLEANUP_MM;
    setCleanupStr(String(cleanupFromRow));
    setOdStr(odMm > 0 ? String(odMm) : "");
    let id = idMm;
    if (isHollow && !(id > 0) && wallMm != null && wallMm > 0 && odMm > 0) {
      id = deriveIdFromWall(odMm, wallMm);
    }
    setIdStr(id > 0 || idMm === 0 ? String(id) : "");
    setFacingStr(String(facingMm ?? 2));
    setKerfStr(String(kerfMm ?? 3));
    const afInit =
      catalogAfNumeric != null
        ? String(catalogAfNumeric)
        : sectionProfileRaw != null && String(sectionProfileRaw).trim() !== ""
          ? String(sectionProfileRaw)
          : "";
    setAfStr(afInit);
    setSectionAreaStr(
      sectionAreaMm2 != null && Number(sectionAreaMm2) > 0 ? String(sectionAreaMm2) : ""
    );
  }, [
    open,
    form,
    isBillet,
    isHollow,
    isHex,
    catalogAfNumeric,
    sectionProfileRaw,
    sectionAreaMm2,
    facingMm,
    kerfMm,
    lengthPerPieceMm,
    densityGcm3,
    materialGrade,
    pricePerKg,
    priceBasisProp,
    catalogPrice,
    catalogUom,
    minReusableMm,
    partsPerBillet,
    partsPerSheetOverride,
    partLengthMm,
    partWidthMm,
    spacingMm,
    borderMarginMm,
    kerfMm,
    odMm,
    idMm,
    wallMm,
    blockMode,
    cleanupMm,
    isSheet,
  ]);

  const lengthNum = Math.max(0, parseFloat(lengthPerPiece) || 0);
  const partWidthNum = Math.max(0, parseFloat(partWidthStr) || 0);
  const spacingNum = Math.max(0, parseFloat(spacingStr) || DEFAULT_SHEET_SPACING_MM);
  const marginNum = Math.max(0, parseFloat(marginStr) || DEFAULT_SHEET_BORDER_MARGIN_MM);
  const thicknessMmParsed = parseThicknessMm(thicknessRaw);
  const densityNum = Math.max(0, parseFloat(density) || 0);
  const priceNum = Math.max(0, parseFloat(priceStr) || 0);
  const odNum = Math.max(0, parseFloat(odStr) || 0);
  const idNum = Math.max(0, parseFloat(idStr) || 0);
  const minReusableNum = Math.max(0, parseFloat(minReusable) || DEFAULT_MIN_REUSABLE_MM);
  const facingNum = Math.max(0, parseFloat(facingStr) || 0);
  const kerfNum = Math.max(0, parseFloat(kerfStr) || 0);
  const hexAllowance = facingNum + kerfNum;
  const cleanupNum = isBillet
    ? Math.max(0, parseFloat(cleanupStr) || DEFAULT_BILLET_CLEANUP_MM)
    : isHex
      ? hexAllowance
      : barAllowance;
  const wallDerived = isHollow && odNum > 0 ? deriveWallFromId(odNum, idNum) : 0;
  const sectionAreaNum = Math.max(0, parseFloat(sectionAreaStr) || 0);
  const afForFormula = afFormulaDisabled ? null : parseNumericSectionProfileMm(afStr) ?? parseNumericSectionProfileMm(sectionProfileRaw);

  const roundResult = useMemo(() => {
    if (form !== "Round Bar") return null;
    return computeRoundBarFormula({
      odMm: odNum,
      lengthPerPieceMm: lengthNum,
      allowanceMm: barAllowance,
      densityGcm3: densityNum,
      pricePerKg: priceNum,
      stockLengthMm,
      qty,
      minReusableMm: minReusableNum,
    });
  }, [form, odNum, lengthNum, barAllowance, densityNum, priceNum, stockLengthMm, qty, minReusableNum]);

  const hollowResult = useMemo(() => {
    if (form !== "Hollow Bar") return null;
    return computeHollowBarFormula({
      odMm: odNum,
      idMm: idNum,
      lengthPerPieceMm: lengthNum,
      allowanceMm: barAllowance,
      densityGcm3: densityNum,
      pricePerKg: priceNum,
      stockLengthMm,
      qty,
      minReusableMm: minReusableNum,
    });
  }, [
    form,
    odNum,
    idNum,
    lengthNum,
    barAllowance,
    densityNum,
    priceNum,
    stockLengthMm,
    qty,
    minReusableNum,
  ]);

  const hexResult = useMemo(() => {
    if (form !== "Hex") return null;
    return computeHexBarFormula({
      numericAfMm: afForFormula ?? (afFormulaDisabled ? sectionProfileRaw : afStr),
      sectionAreaMm2: sectionAreaNum > 0 ? sectionAreaNum : null,
      lengthPerPieceMm: lengthNum,
      facingMm: facingNum,
      kerfMm: kerfNum,
      densityGcm3: densityNum,
      pricePerKg: priceNum,
      stockLengthMm,
      qty,
      minReusableMm: minReusableNum,
    });
  }, [
    form,
    afForFormula,
    afFormulaDisabled,
    sectionProfileRaw,
    afStr,
    sectionAreaNum,
    lengthNum,
    facingNum,
    kerfNum,
    densityNum,
    priceNum,
    stockLengthMm,
    qty,
    minReusableNum,
  ]);

  const billetResult = useMemo(() => {
    if (form !== "Billet") return null;
    return computeBilletFormula({
      xMm: billetX,
      yMm: billetY,
      zMm: billetZ,
      finishedLengthMm: lengthNum,
      cleanupAllowanceMm: cleanupNum,
      densityGcm3: densityNum,
      price: priceNum,
      priceBasis: basis,
      qty,
      partsPerBilletOverride:
        mode === "cut" && partsOverride !== "" ? Number(partsOverride) : null,
      blockMode: mode,
    });
  }, [
    form,
    billetX,
    billetY,
    billetZ,
    lengthNum,
    cleanupNum,
    densityNum,
    priceNum,
    basis,
    qty,
    partsOverride,
    mode,
  ]);

  const sheetResult = useMemo(() => {
    if (!isSheet) return null;
    const sheetBasis = basis === "per_kg" ? "per_kg" : "per_sheet";
    const inputs = {
      sheetW: sheetWidthMm,
      sheetL: sheetLengthMm,
      partL: lengthNum,
      partW: partWidthNum,
      kerf: kerfNum,
      spacing: spacingNum,
      margin: marginNum,
      thicknessMm: thicknessMmParsed,
      price: priceNum,
      priceBasis: sheetBasis,
      qty,
      partsPerSheetOverride:
        sheetPartsOverride.trim() !== "" ? Number(sheetPartsOverride) : null,
    };
    if (open) {
      console.info("[MaterialFormulaPanel] computeSheetFormula inputs", inputs);
    }
    return computeSheetFormula({
      partLengthMm: inputs.partL,
      partWidthMm: inputs.partW,
      sheetLengthMm: inputs.sheetL,
      sheetWidthMm: inputs.sheetW,
      thicknessMm: inputs.thicknessMm,
      kerfMm: inputs.kerf,
      spacingMm: inputs.spacing,
      borderMarginMm: inputs.margin,
      densityGcm3: densityNum,
      price: inputs.price,
      priceBasis: sheetBasis,
      qty: inputs.qty,
      partsPerSheetOverride: inputs.partsPerSheetOverride,
    });
  }, [
    isSheet,
    lengthNum,
    partWidthNum,
    sheetLengthMm,
    sheetWidthMm,
    thicknessMmParsed,
    kerfNum,
    spacingNum,
    marginNum,
    densityNum,
    priceNum,
    basis,
    qty,
    sheetPartsOverride,
    open,
  ]);

  const barResult = roundResult || hollowResult || hexResult;
  const canSaveBar =
    barResult != null && !barResult.blocked && barResult.unitPrice > 0 && densityNum > 0 && priceNum > 0;
  const canSaveBillet =
    billetResult != null && !billetResult.blocked && billetResult.unitPrice > 0 && priceNum > 0;
  const canSaveSheet =
    sheetResult != null && !sheetResult.blocked && sheetResult.unitPrice > 0 && priceNum > 0;
  const canSave = isBillet ? canSaveBillet : isSheet ? canSaveSheet : canSaveBar;
  const catalogIsPerKg = isCatalogPricePerKg(catalogUom);

  const cutLen = barResult?.cutLengthMm ?? 0;
  const stockWarn =
    !isBillet &&
    cutLen > 0 &&
    stockLengthMm > 0 &&
    (stockLengthMm < 2 * cutLen || stockLengthMm <= minReusableNum);

  if (!open) return null;

  const title =
    form === "Hollow Bar"
      ? "Hollow Bar Formula"
      : form === "Billet"
        ? "Billet Formula"
        : form === "Hex"
          ? "Hex Bar Formula"
          : form === "Sheet"
            ? "Sheet / Plate Formula"
            : "Round Bar Formula";

  const metaLine = isBillet
    ? `Clean-up allowance = ${cleanupNum} mm · Qty ${qty}`
    : isSheet
      ? `Kerf ${kerfNum} · spacing ${spacingNum} · margin ${marginNum} mm · Qty ${qty}`
      : isHex
        ? `Allowance = facing ${facingNum} + kerf ${kerfNum} = ${hexAllowance} mm · Qty ${qty}`
        : `Allowance = facing ${facingMm} + kerf ${kerfMm} = ${barAllowance} mm · Qty ${qty}`;

  const panelBody = (
    <>

      {isSheet && sheetResult && (
        <>
          <div className="mb-4 grid gap-2 text-xs sm:grid-cols-4">
            <div>
              Grade: <strong>{materialGrade || "—"}</strong>
            </div>
            <div>
              Thickness:{" "}
              <strong>
                {thicknessMmParsed != null ? `${thicknessMmParsed} mm` : String(thicknessRaw || "—")}
              </strong>
            </div>
            <div>
              Sheet:{" "}
              <strong>
                {sheetLengthMm > 0 && sheetWidthMm > 0
                  ? `${sheetLengthMm} × ${sheetWidthMm} mm`
                  : "—"}
              </strong>
            </div>
          </div>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            <label className="block text-xs">
              <span className={labelClass}>Part length (mm)</span>
              <input
                type="number"
                min={0}
                step="any"
                value={lengthPerPiece}
                onChange={(e) => setLengthPerPiece(e.target.value)}
                className={fieldInputClass}
              />
            </label>
            <label className="block text-xs">
              <span className={labelClass}>Part width (mm)</span>
              <input
                type="number"
                min={0}
                step="any"
                value={partWidthStr}
                onChange={(e) => setPartWidthStr(e.target.value)}
                className={fieldInputClass}
              />
            </label>
            <label className="block text-xs">
              <span className={labelClass}>Parts / sheet override (optional)</span>
              <input
                type="number"
                min={1}
                step={1}
                value={sheetPartsOverride}
                onChange={(e) => setSheetPartsOverride(e.target.value)}
                placeholder={`Auto: ${sheetResult.areaPartsPerSheetRaw}`}
                className={fieldInputClass}
              />
            </label>
          </div>
          <div className={sheetAllowancePanelClass}>
            <p className={subPanelTitleClass}>Sheet allowances</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="block text-xs">
                <span className={labelClass}>Beam kerf (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={kerfStr}
                  onChange={(e) => setKerfStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block text-xs">
                <span className={labelClass}>Part spacing (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={spacingStr}
                  onChange={(e) => setSpacingStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block text-xs">
                <span className={labelClass}>Border margin (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={marginStr}
                  onChange={(e) => setMarginStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
            </div>
          </div>
          <div className="mb-4 flex flex-wrap gap-3 text-xs">
            <span className="font-semibold text-slate-700">Price basis:</span>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                checked={basis === "per_sheet"}
                onChange={() => setBasis("per_sheet")}
              />
              Per sheet
            </label>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                checked={basis === "per_kg"}
                onChange={() => setBasis("per_kg")}
                disabled={thicknessMmParsed == null}
              />
              Per kg
            </label>
            {thicknessMmParsed == null && (
              <span className={hintWarnClass}>Per kg needs numeric thickness (mm) on the item.</span>
            )}
          </div>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            {basis === "per_kg" && (
              <label className="block text-xs">
                <span className={labelClass}>Density (g/cm³)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={density}
                  onChange={(e) => setDensity(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
            )}
            <label className="block text-xs">
              <span className={labelClass}>
                {basis === "per_sheet" ? "Price per sheet (£)" : "Price per kg (£/kg)"}
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                className={fieldInputClass}
              />
            </label>
          </div>
          <div className="mb-4 grid gap-2 text-xs sm:grid-cols-4">
            <div>
              P (pricing): <strong>{sheetResult.partsPerSheet}</strong> (area:{" "}
              {sheetResult.areaPartsPerSheetRaw})
            </div>
            <div>
              Grid fit: <strong>{sheetResult.gridFit}</strong>
            </div>
            <div>
              Sheets: <strong>{sheetResult.sheetsNeeded}</strong>
            </div>
            <div>
              Unit: <strong>£{formatUnitPrice(sheetResult.unitPrice)}</strong>
            </div>
          </div>
          <div className="mb-4 grid gap-2 text-xs sm:grid-cols-2">
            <div>
              Skeleton scrap: <strong>{Math.round(sheetResult.skeletonScrapMm2)} mm²</strong> (
              {sheetResult.skeletonScrapPctOfSheet.toFixed(2)}% of sheet)
            </div>
            <div>
              Job cost: <strong>£{formatMoney2(sheetResult.jobCost)}</strong>
            </div>
          </div>
          {sheetResult.areaOverGridWarning && (
            <p className={warnBannerClass}>
              Area estimate may overstate parts per sheet. Use the override if you have a nesting
              result.
            </p>
          )}
          {sheetResult.blocked && sheetResult.blockReason && (
            <p className="mb-3 text-[11px] font-medium text-red-700">{sheetResult.blockReason}</p>
          )}
        </>
      )}

      {isHex && (
        <>
          <div className={subPanelClass}>
            <p className={subPanelTitleClass}>Step 1: Cut length</p>
            <div className="grid gap-2 sm:grid-cols-5">
              <label className="block text-xs">
                <span className={labelClass}>Length per piece (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={lengthPerPiece}
                  onChange={(e) => setLengthPerPiece(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block text-xs">
                <span className={labelClass}>Facing (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={facingStr}
                  onChange={(e) => setFacingStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block text-xs">
                <span className={labelClass}>Kerf (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={kerfStr}
                  onChange={(e) => setKerfStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>= Cut length</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {hexResult?.cutLengthMm ?? 0} mm
                </div>
              </div>
            </div>
            {stockWarn && (
              <div className="mt-3 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs font-medium text-yellow-900">
                Only 1 part fits per bar; the whole bar is charged. Check the stock length.
              </div>
            )}
          </div>

          <div className={subPanelClass}>
            <p className={subPanelTitleClass}>
              Step 2: Area — (√3/2) × A/F² or section area override
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block text-xs">
                <span className={labelClass}>A/F (mm)</span>
                <input
                  type="text"
                  value={afStr}
                  onChange={(e) => !afFormulaDisabled && setAfStr(e.target.value)}
                  disabled={afFormulaDisabled}
                  className={fieldInputDisabledClass}
                />
                {afFormulaDisabled && (
                  <p className={`mt-1 text-[11px] ${hintWarnClass}`}>
                    Non-numeric profile — enter section area below.
                  </p>
                )}
              </label>
              <label className="block text-xs">
                <span className={labelClass}>
                  Section area (mm²){afFormulaDisabled ? " *" : ""}
                </span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sectionAreaStr}
                  onChange={(e) => setSectionAreaStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>Area used</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {hexResult && !hexResult.blocked
                    ? `${hexResult.areaMm2.toFixed(2)} mm²`
                    : afForFormula != null
                      ? `${hexAreaMm2FromAf(afForFormula).toFixed(2)} mm²`
                      : "—"}
                </div>
              </div>
              <label className="block text-xs">
                <span className={labelClass}>Density (g/cm³)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={density}
                  onChange={(e) => setDensity(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>Weight / piece</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {hexResult && !hexResult.blocked
                    ? `${formatWeightKg(hexResult.weightKg)} kg`
                    : "—"}
                </div>
              </div>
            </div>
          </div>

          <div className={subPanelClass}>
            <p className={subPanelTitleClass}>
              Step 3: Price + scrap (qty-dependent)
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs">
                <span className={labelClass}>Price per kg (£/kg)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block text-xs">
                <span className={labelClass}>Min reusable length (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={minReusable}
                  onChange={(e) => setMinReusable(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>Unit price (£/piece)</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {hexResult && !hexResult.blocked
                    ? `£${formatUnitPrice(hexResult.unitPrice)}`
                    : "—"}
                </div>
              </div>
            </div>
            {hexResult && !hexResult.blocked && (
              <div className="mt-3 grid gap-2 text-xs text-slate-700 sm:grid-cols-4">
                <div>
                  Scrap length: <strong>{hexResult.scrap.scrapLengthMm} mm</strong>
                </div>
                <div>
                  Scrap cost (job): <strong>£{formatMoney2(hexResult.scrapCost)}</strong>
                </div>
                <div>
                  P = {hexResult.scrap.piecesPerBar} pcs/bar · Line{" "}
                  <strong>£{formatMoney2(hexResult.lineCost)}</strong>
                </div>
              </div>
            )}
            {hexResult?.blocked && (
              <p className="mt-2 text-[11px] font-medium text-red-700">{hexResult.blockReason}</p>
            )}
          </div>
        </>
      )}

      {!isBillet && !isHex && !isSheet && (
        <>
          <div className={subPanelClass}>
            <p className={subPanelTitleClass}>Step 1: Cut length</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="block text-xs">
                <span className={labelClass}>Length per piece (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={lengthPerPiece}
                  onChange={(e) => setLengthPerPiece(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>+ Allowance</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-medium">{barAllowance} mm</div>
              </div>
              <div className="text-xs">
                <span className={labelClass}>= Cut length</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {barResult?.cutLengthMm ?? 0} mm
                </div>
              </div>
            </div>
            {stockWarn && (
              <div className="mt-3 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs font-medium text-yellow-900">
                Only 1 part fits per bar; the whole bar is charged. Check the stock length.
                <span className="mt-0.5 block font-normal text-yellow-800/90">
                  Stock {stockLengthMm} mm
                  {stockLengthMm <= minReusableNum
                    ? ` ≤ min reusable ${minReusableNum} mm`
                    : ` < 2 × cut ${cutLen} mm`}
                </span>
              </div>
            )}
          </div>

          <div className={subPanelClass}>
            <p className={subPanelTitleClass}>
              Step 2: Weight — π × area × cut × density
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
              <div className="text-xs">
                <span className={labelClass}>π</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5">{formatPi()}</div>
              </div>
              <label className="block text-xs">
                <span className={labelClass}>OD (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={odStr}
                  onChange={(e) => setOdStr(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              {isHollow && (
                <label className="block text-xs">
                  <span className={labelClass}>ID (mm)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={idStr}
                    onChange={(e) => setIdStr(e.target.value)}
                    className={fieldInputClass}
                  />
                  <span className="mt-0.5 block text-[10px] text-slate-500">
                    Wall ≈ {wallDerived.toFixed(2)} mm
                  </span>
                </label>
              )}
              <label className="block text-xs">
                <span className={labelClass}>Density (g/cm³)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={density}
                  onChange={(e) => setDensity(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>= Weight</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {barResult && !barResult.blocked
                    ? `${formatWeightKg(barResult.weightKg)} kg`
                    : "—"}
                </div>
              </div>
            </div>
          </div>

          <div className={subPanelClass}>
            <p className={subPanelTitleClass}>
              Step 3: Price + scrap (Qty-dependent)
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs">
                <span className={labelClass}>Price per kg (£/kg)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  className={fieldInputClass}
                />
                {!catalogIsPerKg && (
                  <p className="mt-1 text-[11px] text-slate-500">Enter the vendor&apos;s price per kg</p>
                )}
              </label>
              <label className="block text-xs">
                <span className={labelClass}>Min reusable length (mm)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={minReusable}
                  onChange={(e) => setMinReusable(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="text-xs">
                <span className={labelClass}>Material / piece</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {barResult && !barResult.blocked
                    ? `£${formatUnitPrice(barResult.materialPerPiece)}`
                    : "—"}
                </div>
              </div>
              <div className="text-xs">
                <span className={labelClass}>Unit price (£/piece)</span>
                <div className="rounded-md bg-slate-100 px-2 py-1.5 font-semibold">
                  {barResult && !barResult.blocked
                    ? `£${formatUnitPrice(barResult.unitPrice)}`
                    : "—"}
                </div>
              </div>
            </div>
            {barResult && !barResult.blocked && (
              <div className="mt-3 grid gap-2 text-xs text-slate-700 sm:grid-cols-4">
                <div>
                  Scrap length: <strong>{barResult.scrap.scrapLengthMm} mm</strong>
                </div>
                <div>
                  Scrap cost (job): <strong>£{formatMoney2(barResult.scrapCost)}</strong>
                </div>
                <div>
                  Scrap / piece:{" "}
                  <strong>£{formatUnitPrice(barResult.scrap.scrapSharePerPiece)}</strong>
                </div>
                <div>
                  P = {barResult.scrap.piecesPerBar} pcs/bar · Line{" "}
                  <strong>£{formatMoney2(barResult.lineCost)}</strong>
                </div>
              </div>
            )}
            {barResult?.blocked && (
              <p className="mt-2 text-[11px] font-medium text-red-700">{barResult.blockReason}</p>
            )}
          </div>
        </>
      )}

      {isBillet && billetResult && (
        <>
          <div className="mb-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBasis("per_kg")}
              className={`${segBtnBase} ${basis === "per_kg" ? segBtnActive : segBtnIdle}`}
            >
              Price per kg
            </button>
            <button
              type="button"
              onClick={() => setBasis("per_billet")}
              className={`${segBtnBase} ${basis === "per_billet" ? segBtnActive : segBtnIdle}`}
            >
              Price per billet
            </button>
          </div>

          <div className="mb-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode("cut")}
              className={`${segBtnBase} ${mode === "cut" ? segBtnActive : segBtnIdle}`}
            >
              Cut from billet (parts per billet from length)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("discrete");
                setPartsOverride("");
              }}
              className={`${segBtnBase} ${mode === "discrete" ? segBtnActive : segBtnIdle}`}
            >
              Discrete (1 billet = 1 part)
            </button>
          </div>
          <p className="mb-3 text-[11px] text-slate-500">
            Also changes how many billets stock requests.
          </p>

          <div className={`${subPanelClass} grid gap-2 sm:grid-cols-3`}>
            <label className="block text-xs">
              <span className={labelClass}>Finished part length (mm)</span>
              <input
                type="number"
                min={0}
                step="any"
                value={lengthPerPiece}
                onChange={(e) => setLengthPerPiece(e.target.value)}
                className={fieldInputClass}
              />
            </label>
            <label className="block text-xs">
              <span className={labelClass}>Clean-up allowance (mm)</span>
              <input
                type="number"
                min={0}
                step="any"
                value={cleanupStr}
                onChange={(e) => setCleanupStr(e.target.value)}
                className={fieldInputClass}
              />
              {billetResult.cleanupWarn && (
                <p className={`mt-1 text-[11px] ${hintWarnClass}`}>Expected 3–5 mm</p>
              )}
            </label>
            <label className="block text-xs">
              <span className={labelClass}>Parts per billet</span>
              {mode === "cut" ? (
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={partsOverride}
                  onChange={(e) => setPartsOverride(e.target.value)}
                  placeholder={`Auto: floor(X ÷ (finished+clean-up)) = ${billetResult.partsPerBillet}`}
                  className={fieldInputClass}
                />
              ) : (
                <div className="rounded-md bg-slate-100 px-2 py-1.5 text-sm font-medium">
                  1 (locked)
                </div>
              )}
            </label>
            {basis === "per_kg" && (
              <label className="block text-xs">
                <span className={labelClass}>Density (g/cm³)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={density}
                  onChange={(e) => setDensity(e.target.value)}
                  className={fieldInputClass}
                />
              </label>
            )}
            <label className="block text-xs">
              <span className={labelClass}>
                {basis === "per_billet" ? "Price per billet (£)" : "Price per kg (£/kg)"}
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                className={fieldInputClass}
              />
            </label>
          </div>

          <div className="mb-4 grid gap-2 text-xs sm:grid-cols-5">
            <div>
              Billet cost: <strong>£{formatMoney2(billetResult.billetCost)}</strong>
            </div>
            <div>
              Parts / billet: <strong>{billetResult.partsPerBillet}</strong>
            </div>
            <div>
              Billets needed: <strong>{billetResult.billetsNeeded}</strong>
            </div>
            <div>
              Job cost: <strong>£{formatMoney2(billetResult.jobCost)}</strong>
            </div>
            <div>
              Unit price: <strong>£{formatUnitPrice(billetResult.unitPrice)}</strong>
            </div>
          </div>
          {billetResult.blocked && (
            <p className="mb-3 text-[11px] font-medium text-red-700">{billetResult.blockReason}</p>
          )}
        </>
      )}

      <div className={`flex flex-wrap gap-2 ${bomV2Layout ? "pt-2 border-t border-[#F0F0F0] mt-4" : ""}`}>
        <button
          type="button"
          disabled={!canSave || saving}
          onClick={() => {
            if (isSheet && sheetResult) {
              const overrideVal =
                sheetPartsOverride.trim() !== "" ? Math.max(1, Math.floor(Number(sheetPartsOverride))) : null;
              onSave({
                form: "Sheet",
                length_per_piece_mm: lengthNum,
                part_length_mm: lengthNum,
                part_width_mm: partWidthNum,
                facing_allowance: 0,
                kerf_allowance: kerfNum,
                cleanup_allowance: 0,
                allowance_mm: 0,
                part_spacing: spacingNum,
                border_margin: marginNum,
                parts_per_sheet_override: overrideVal,
                density_g_cm3: basis === "per_kg" ? densityNum : null,
                price_per_kg: priceNum,
                sheet_price: priceNum,
                price_basis: basis === "per_kg" ? "per_kg" : "per_sheet",
                min_reusable_mm: 0,
                parts_per_billet: null,
                block_mode: null,
                bar_outer_diameter: null,
                bar_inner_diameter: null,
                stock_length_mm: null,
                billet_x_mm: null,
                billet_y_mm: null,
                billet_z_mm: null,
                section_profile: null,
                section_area_mm2: null,
                material_grade: materialGrade || null,
                base_unit_price: storeUnitPrice(sheetResult.sheetCost / Math.max(1, sheetResult.partsPerSheet)),
                scrap_cost: 0,
                unit_price: storeUnitPrice(sheetResult.unitPrice),
                formula_qty: qty,
                unit_of_measure: "Pieces",
              });
              return;
            }
            if (isBillet && billetResult) {
              onSave({
                form: "Billet",
                length_per_piece_mm: lengthNum,
                facing_allowance: Number(facingMm) || 0,
                kerf_allowance: Number(kerfMm) || 0,
                cleanup_allowance: cleanupNum,
                allowance_mm: cleanupNum,
                density_g_cm3: basis === "per_kg" ? densityNum : null,
                price_per_kg: priceNum,
                price_basis: basis,
                min_reusable_mm: minReusableNum,
                parts_per_billet: billetResult.partsPerBillet,
                block_mode: mode,
                bar_outer_diameter: null,
                bar_inner_diameter: null,
                stock_length_mm: null,
                billet_x_mm: billetX > 0 ? billetX : null,
                billet_y_mm: billetY > 0 ? billetY : null,
                billet_z_mm: billetZ > 0 ? billetZ : null,
                section_profile: null,
                section_area_mm2: null,
                material_grade: materialGrade || null,
                base_unit_price: storeUnitPrice(billetResult.billetCost / billetResult.partsPerBillet),
                scrap_cost: 0,
                unit_price: storeUnitPrice(billetResult.unitPrice),
                formula_qty: qty,
                unit_of_measure: "Pieces",
              });
              return;
            }
            if (isHex && hexResult) {
              const savedAf = parseNumericSectionProfileMm(afStr);
              onSave({
                form: "Hex",
                length_per_piece_mm: lengthNum,
                facing_allowance: facingNum,
                kerf_allowance: kerfNum,
                cleanup_allowance: 0,
                allowance_mm: hexAllowance,
                density_g_cm3: densityNum,
                price_per_kg: priceNum,
                price_basis: "per_kg",
                min_reusable_mm: minReusableNum,
                parts_per_billet: hexResult.scrap.piecesPerBar,
                bar_outer_diameter: null,
                bar_inner_diameter: null,
                stock_length_mm: stockLengthMm > 0 ? stockLengthMm : null,
                billet_x_mm: null,
                billet_y_mm: null,
                billet_z_mm: null,
                section_profile: savedAf,
                section_area_mm2: sectionAreaNum > 0 ? sectionAreaNum : null,
                material_grade: materialGrade || null,
                base_unit_price: storeUnitPrice(hexResult.baseUnitPrice),
                scrap_cost: roundMoneySafe(hexResult.scrapCost),
                unit_price: storeUnitPrice(hexResult.unitPrice),
                formula_qty: qty,
                unit_of_measure: "Pieces",
              });
              return;
            }
            if (!barResult) return;
            onSave({
              form: isHollow ? "Hollow Bar" : "Round Bar",
              length_per_piece_mm: lengthNum,
              facing_allowance: Number(facingMm) || 0,
              kerf_allowance: Number(kerfMm) || 0,
              cleanup_allowance: Number(cleanupMm) || 0,
              allowance_mm: barAllowance,
              density_g_cm3: densityNum,
              price_per_kg: priceNum,
              price_basis: "per_kg",
              min_reusable_mm: minReusableNum,
              parts_per_billet: barResult.scrap.piecesPerBar,
              bar_outer_diameter: odNum,
              bar_inner_diameter: isHollow ? idNum : null,
              stock_length_mm: stockLengthMm > 0 ? stockLengthMm : null,
              billet_x_mm: null,
              billet_y_mm: null,
              billet_z_mm: null,
              section_profile: null,
              section_area_mm2: null,
              material_grade: materialGrade || null,
              base_unit_price: storeUnitPrice(barResult.baseUnitPrice),
              scrap_cost: roundMoneySafe(barResult.scrapCost),
              unit_price: storeUnitPrice(barResult.unitPrice),
              formula_qty: qty,
              unit_of_measure: "Pieces",
            });
          }}
          className={
            bomV2Layout
              ? `${inv2PrimaryButtonClass} disabled:opacity-50`
              : "rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          }
        >
          {saving ? "Saving…" : "Save formula price"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={
            bomV2Layout
              ? inv2GhostButtonClass
              : "rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          }
        >
          Cancel
        </button>
      </div>
    </>
  );

  if (bomV2Layout) {
    return (
      <div className="mt-3 w-full rounded-2xl border border-[#E8E8E8] bg-white shadow-sm overflow-hidden text-sm text-[#1F192F]">
        <header className="px-5 sm:px-6 py-4 border-b border-[#F0F0F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
              aria-hidden
            >
              <img src={summaryIcon} alt="" className="w-[22px] h-[22px]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#1F192F] leading-tight">{title}</h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5">{metaLine}</p>
            </div>
          </div>
        </header>
        <div className="px-5 sm:px-6 py-5 sm:py-6">{panelBody}</div>
      </div>
    );
  }

  return (
    <div className="mt-3 w-full rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm text-slate-800">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-xs font-bold uppercase tracking-wide text-amber-900">{title}</h5>
        <span className="text-[11px] text-slate-500">{metaLine}</span>
      </div>
      {panelBody}
    </div>
  );
};

function roundMoneySafe(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}
