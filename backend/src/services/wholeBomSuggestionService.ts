import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Item } from "../entity/Item";
import { ItemVendor } from "../entity/ItemVendor";
import {
  CONSUMABLES_HARDWARE_CATEGORY,
  TOOLING_CATEGORY,
  isToolingCategory,
} from "../constants/inventoryCategories";
import {
  explodeBomPiecesForPricing,
  isFormulaConfiguredBom,
} from "./quotationMaterialFormulaBom";
import {
  buildLineCoverageFromInputs,
  computeWholeBomSuggestion,
  type WholeBomLineCoverage,
  type WholeBomLineInput,
  type WholeBomRawFormulaLine,
} from "../shared/wholeBomSuggestion.logic";
import { parseThicknessMm, parseCatalogDimensionMm } from "../utils/materialFormulaCost";
import {
  buildLowestVendorPriceByItem,
  resolveBomLineUnitPrice,
} from "./bomLineUnitPrice";

function materialFormKind(
  form: string | null | undefined
): WholeBomRawFormulaLine["materialForm"] | null {
  const f = String(form || "").toLowerCase();
  if (f.includes("hex")) return "Hex";
  if (f.includes("sheet")) return "Sheet";
  if (f.includes("hollow")) return "Hollow Bar";
  if (f.includes("billet") || f.includes("block")) return "Billet";
  if (f.includes("round")) return "Round Bar";
  return null;
}

function buildRawLine(
  bom: BOM,
  component: Item,
  piecesPerAssembly: number
): WholeBomRawFormulaLine | null {
  const kind = materialFormKind(component.material_form);
  if (!kind || !isFormulaConfiguredBom(bom, component)) return null;

  const lineKey = `bom-${bom.id}`;
  const label = component.itemName || component.itemId || `Item ${component.id}`;
  const density =
    bom.densityGCm3 != null && Number(bom.densityGCm3) > 0
      ? Number(bom.densityGCm3)
      : component.material_density != null
        ? Number(component.material_density)
        : 0;
  const price = bom.pricePerKg != null ? Number(bom.pricePerKg) : 0;
  const stockLengthMm =
    bom.stockLengthMm != null && Number(bom.stockLengthMm) > 0
      ? Number(bom.stockLengthMm)
      : component.stock_length != null
        ? Number(component.stock_length)
        : 0;
  const minReusableMm =
    bom.minReusableMm != null && Number(bom.minReusableMm) > 0
      ? Number(bom.minReusableMm)
      : 300;
  const lengthPerPieceMm = bom.cutLength != null ? Number(bom.cutLength) : 0;
  const facing = bom.facingAllowance != null ? Number(bom.facingAllowance) : 2;
  const kerf = bom.kerfAllowance != null ? Number(bom.kerfAllowance) : 3;
  const od =
    bom.barOuterDiameter != null
      ? Number(bom.barOuterDiameter)
      : component.outer_diameter != null
        ? Number(component.outer_diameter)
        : 0;
  const id =
    bom.barInnerDiameter != null
      ? Number(bom.barInnerDiameter)
      : component.inner_diameter != null
        ? Number(component.inner_diameter)
        : 0;

  const base = {
    role: "raw_formula" as const,
    lineKey,
    bomId: bom.id,
    componentItemId: component.id,
    label,
    materialForm: kind,
    piecesPerAssembly,
  };

  if (kind === "Round Bar") {
    return {
      ...base,
      roundBar: {
        odMm: od,
        lengthPerPieceMm,
        facingMm: facing,
        kerfMm: kerf,
        densityGcm3: density,
        pricePerKg: price,
        stockLengthMm,
        minReusableMm,
      },
    };
  }
  if (kind === "Hollow Bar") {
    return {
      ...base,
      hollowBar: {
        odMm: od,
        idMm: id,
        lengthPerPieceMm,
        facingMm: facing,
        kerfMm: kerf,
        densityGcm3: density,
        pricePerKg: price,
        stockLengthMm,
        minReusableMm,
      },
    };
  }
  if (kind === "Hex") {
    return {
      ...base,
      hexBar: {
        numericAfMm: bom.sectionProfile ?? component.section_profile,
        sectionAreaMm2:
          bom.sectionAreaMm2 != null ? Number(bom.sectionAreaMm2) : null,
        lengthPerPieceMm,
        facingMm: facing,
        kerfMm: kerf,
        densityGcm3: density,
        pricePerKg: price,
        stockLengthMm,
        minReusableMm,
      },
    };
  }
  if (kind === "Sheet") {
    const partL = bom.partLength != null ? Number(bom.partLength) : 0;
    const partW = bom.partWidth != null ? Number(bom.partWidth) : 0;
    return {
      ...base,
      sheet: {
        partLengthMm: partL,
        partWidthMm: partW,
        sheetLengthMm: parseCatalogDimensionMm(component.length) ?? 0,
        sheetWidthMm: parseCatalogDimensionMm(component.width) ?? 0,
        thicknessMm: parseThicknessMm(component.thickness),
        kerfMm: kerf,
        spacingMm: bom.partSpacing != null ? Number(bom.partSpacing) : 5,
        borderMarginMm: bom.borderMargin != null ? Number(bom.borderMargin) : 10,
        densityGcm3: density,
        price,
        priceBasis: bom.priceBasis === "per_sheet" ? "per_sheet" : "per_kg",
        partsPerSheetOverride:
          bom.partsPerSheetOverride != null ? Number(bom.partsPerSheetOverride) : null,
      },
    };
  }
  const x =
    bom.billetXMm != null
      ? Number(bom.billetXMm)
      : component.length != null
        ? Number(component.length)
        : 0;
  const y =
    bom.billetYMm != null
      ? Number(bom.billetYMm)
      : component.width != null
        ? Number(component.width)
        : 0;
  const z =
    bom.billetZMm != null
      ? Number(bom.billetZMm)
      : component.height != null
        ? Number(component.height)
        : 0;
  return {
    ...base,
    billet: {
      xMm: x,
      yMm: y,
      zMm: z,
      finishedLengthMm: lengthPerPieceMm,
      cleanupAllowanceMm: bom.cleanupAllowance != null ? Number(bom.cleanupAllowance) : 3,
      densityGcm3: density,
      price,
      priceBasis: bom.priceBasis === "per_billet" ? "per_billet" : "per_kg",
      partsPerBilletOverride:
        bom.partsPerBillet != null && Number(bom.partsPerBillet) > 0
          ? Number(bom.partsPerBillet)
          : null,
      blockMode: bom.blockMode,
    },
  };
}

export type WholeBomSuggestionBuild = {
  pricingLines: WholeBomLineInput[];
  lineCoverage: WholeBomLineCoverage[];
};

export async function buildWholeBomSuggestionLines(rootItemId: number): Promise<WholeBomSuggestionBuild> {
  const bomRepo = AppDataSource.getRepository(BOM);
  const pieceLines = await explodeBomPiecesForPricing(rootItemId, 1);
  const componentIds = [...new Set(pieceLines.map((l) => l.component.id))];
  const childBomCounts = new Map<number, number>();
  if (componentIds.length > 0) {
    const rows = await bomRepo
      .createQueryBuilder("b")
      .select("b.parentItemId", "parentId")
      .addSelect("COUNT(*)", "cnt")
      .where("b.parentItemId IN (:...ids)", { ids: componentIds })
      .groupBy("b.parentItemId")
      .getRawMany();
    rows.forEach((r) => childBomCounts.set(Number(r.parentId), Number(r.cnt)));
  }

  const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
  const [primaryVendors, allVendors] = await Promise.all([
    componentIds.length > 0
      ? itemVendorRepo.find({
          where: { itemId: In(componentIds), isPrimary: true },
          relations: ["vendor"],
        })
      : Promise.resolve([]),
    componentIds.length > 0
      ? itemVendorRepo.find({
          where: { itemId: In(componentIds) },
          relations: ["vendor"],
        })
      : Promise.resolve([]),
  ]);
  const primaryVendorMap = new Map(primaryVendors.map((v) => [v.itemId, v]));
  const lowestVendorPriceByItem = buildLowestVendorPriceByItem(allVendors);
  const unitPriceFor = (bom: BOM, comp: Item) =>
    resolveBomLineUnitPrice(bom, comp, primaryVendorMap, lowestVendorPriceByItem);

  const out: WholeBomLineInput[] = [];
  const coverageExtra: WholeBomLineCoverage[] = [];
  for (const line of pieceLines) {
    const comp = line.component;
    if ((childBomCounts.get(comp.id) ?? 0) > 0) {
      coverageExtra.push({
        lineKey: `bom-${line.bom.id}`,
        bomId: line.bom.id,
        label: comp.itemName || comp.itemId || `Item ${comp.id}`,
        status: "assembly",
        hint: "Child BOM — cost rolls up from descendant lines (parent line not priced separately)",
        rollUpSource: "descendants",
      });
      continue;
    }

    const piecesPerAssembly = Number(line.piecesNeeded) || 0;
    if (piecesPerAssembly <= 0) continue;

    const cat = String(comp.inventory_category || "").trim();
    if (isToolingCategory(cat) || cat === TOOLING_CATEGORY) {
      const unitPrice = unitPriceFor(line.bom, comp);
      out.push({
        role: "tooling",
        lineKey: `bom-${line.bom.id}`,
        bomId: line.bom.id,
        componentItemId: comp.id,
        label: comp.itemName || comp.itemId || `Item ${comp.id}`,
        piecesPerAssembly,
        unitPrice,
      });
      continue;
    }

    const raw = buildRawLine(line.bom, comp, piecesPerAssembly);
    if (raw) {
      out.push(raw);
      continue;
    }

    const rawKind = materialFormKind(comp.material_form);
    if (rawKind) {
      const unitPrice = unitPriceFor(line.bom, comp);
      out.push({
        role: "raw_catalog",
        lineKey: `bom-${line.bom.id}`,
        bomId: line.bom.id,
        componentItemId: comp.id,
        label: comp.itemName || comp.itemId || `Item ${comp.id}`,
        materialForm: rawKind,
        piecesPerAssembly,
        unitPrice,
      });
      continue;
    }

    if (cat === CONSUMABLES_HARDWARE_CATEGORY) {
      const unitPrice = unitPriceFor(line.bom, comp);
      const pv = primaryVendorMap.get(comp.id);
      const moq = Math.max(1, Number(pv?.minimumOrderQuantity ?? 1) || 1);
      out.push({
        role: "consumable",
        lineKey: `bom-${line.bom.id}`,
        bomId: line.bom.id,
        componentItemId: comp.id,
        label: comp.itemName || comp.itemId || `Item ${comp.id}`,
        piecesPerAssembly,
        unitPrice,
        minimumOrderQty: moq,
      });
      continue;
    }

    const unitPrice = unitPriceFor(line.bom, comp);
    out.push({
      role: "other",
      lineKey: `bom-${line.bom.id}`,
      bomId: line.bom.id,
      componentItemId: comp.id,
      label: comp.itemName || comp.itemId || `Item ${comp.id}`,
      piecesPerAssembly,
      unitPrice,
    });
  }
  return {
    pricingLines: out,
    lineCoverage: buildLineCoverageFromInputs(out, coverageExtra),
  };
}

export async function computeWholeBomSuggestionForItem(itemId: number, assemblyQty: number) {
  const { pricingLines, lineCoverage } = await buildWholeBomSuggestionLines(itemId);
  return computeWholeBomSuggestion(itemId, assemblyQty, pricingLines, { lineCoverage });
}
