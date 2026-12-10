import QRCode from "qrcode";
import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Item } from "../entity/Item";
import { Routing } from "../entity/Routing";
import { Vendor } from "../entity/Vendor";

export type ItemManufacturingTravelerPdfData = {
  itemCode: string;
  itemName: string;
  itemSubtitle: string;
  revision: string;
  itemType: string;
  itemUom: string;
  itemCost: string;
  itemStatus: string;
  timestamp: string;
  footerDate: string;
  qrDataUrl: string;
  bomComponents: Array<{
    quantityPerUnit: number | string;
    unitOfMeasure: string;
    unitPrice: number | null;
    notes: string | null;
    includeCostInBom: boolean;
    componentCost?: number;
    componentItem: {
      id: number;
      itemId: string;
      itemName: string;
      itemTitle?: string;
      inventory_category?: string | null;
      itemCategory?: string | null;
    };
  }>;
  routingOperations: Array<{
    operationSequence: number;
    operationName: string;
    machineType: string | null;
    setupTimeMinutes: number;
    runtimePerUnitMinutes: number;
    hourlyCostPerHour: number | null;
    isSubcontracted: boolean;
    vendorId: number | null;
    notes: string | null;
  }>;
  vendors: Array<{ id: number; vendorName: string }>;
  isMake: boolean;
};

const isMakeItemType = (itemType: string | null | undefined): boolean => {
  const t = String(itemType || "").toLowerCase();
  return t.includes("make");
};

const formatTimestamp = (d = new Date()): string =>
  d.toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

const formatFooterDate = (d = new Date()): string =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export async function buildItemManufacturingTravelerPdfData(
  itemId: number,
  publicBaseUrl?: string
): Promise<ItemManufacturingTravelerPdfData | null> {
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) return null;

  const itemCode = String(item.itemId || item.id).trim();
  const itemName = String(item.itemName || item.itemSubtitle || itemCode).trim();
  const isMake = isMakeItemType(item.item_type);

  let bomComponents: ItemManufacturingTravelerPdfData["bomComponents"] = [];
  let routingOperations: ItemManufacturingTravelerPdfData["routingOperations"] = [];

  if (isMake) {
    const bomRepo = AppDataSource.getRepository(BOM);
    const bomEntries = await bomRepo.find({
      where: { parentItemId: itemId },
      relations: ["componentItem"],
      order: { createdAt: "ASC" },
    });

    bomComponents = bomEntries.map((bom) => {
      const comp = bom.componentItem;
      const unitPrice =
        bom.unitPrice != null
          ? Number(bom.unitPrice)
          : Number(comp?.default_unit_price ?? comp?.perUnitPrice ?? 0);
      const qty = Number(bom.quantityPerUnit ?? 0);
      const componentCost = qty * unitPrice;
      return {
        quantityPerUnit: bom.quantityPerUnit ?? qty,
        unitOfMeasure: bom.unitOfMeasure || comp?.unit_of_measure || "Pieces",
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : null,
        notes: bom.notes,
        includeCostInBom: bom.includeCostInBom !== false,
        componentCost,
        componentItem: {
          id: comp.id,
          itemId: comp.itemId,
          itemName: comp.itemName,
          itemTitle: comp.itemName,
          inventory_category: comp.inventory_category,
        },
      };
    });

    const routingRepo = AppDataSource.getRepository(Routing);
    const routings = await routingRepo.find({
      where: { itemId },
      order: { operationSequence: "ASC" },
    });
    routingOperations = routings.map((r) => ({
      operationSequence: r.operationSequence,
      operationName: r.operationName,
      machineType: r.machineType,
      setupTimeMinutes: r.setupTimeMinutes || 0,
      runtimePerUnitMinutes: Number(r.runtimePerUnitMinutes || 0),
      hourlyCostPerHour: r.hourlyCostPerHour != null ? Number(r.hourlyCostPerHour) : null,
      isSubcontracted: Boolean(r.isSubcontracted),
      vendorId: r.vendorId,
      notes: r.notes,
    }));
  }

  const vendorRepo = AppDataSource.getRepository(Vendor);
  const vendorIds = [
    ...new Set(routingOperations.map((o) => o.vendorId).filter((id): id is number => id != null)),
  ];
  const vendors =
    vendorIds.length > 0
      ? (await vendorRepo.find({ where: { id: In(vendorIds) } })).map((v) => ({
          id: v.id,
          vendorName: v.vendorName,
        }))
      : [];

  const base = (publicBaseUrl || process.env.VITE_PUBLIC_APP_URL || "https://ampracore.com").replace(
    /\/$/,
    ""
  );
  const qrUrl = `${base}/app/items/view/${encodeURIComponent(String(itemId))}`;
  let qrDataUrl = "";
  try {
    qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 200,
      margin: 1,
      color: { dark: "#0F172A", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
  } catch {
    qrDataUrl = "";
  }

  const perUnit = Number(item.perUnitPrice ?? item.default_unit_price ?? 0);
  const now = new Date();

  return {
    itemCode,
    itemName,
    itemSubtitle: item.itemSubtitle || "",
    revision: item.revision ? String(item.revision).trim() : "",
    itemType: item.item_type || "—",
    itemUom: item.unit_of_measure || "Pieces",
    itemCost: Number.isFinite(perUnit) ? `£${perUnit.toFixed(2)}` : "£0.00",
    itemStatus: item.status || "Draft",
    timestamp: formatTimestamp(now),
    footerDate: formatFooterDate(now),
    qrDataUrl,
    bomComponents,
    routingOperations,
    vendors,
    isMake,
  };
}
