import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { In } from "typeorm";
import { ItemVendor } from "../entity/ItemVendor";
import { Item } from "../entity/Item";
import { Vendor } from "../entity/Vendor";

/**
 * GET all vendors for an item
 * GET /api/items/:itemId/vendors
 */
export const getItemVendors = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    // First, fetch the item to get its primary vendor
    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({
      where: { id: itemId },
      relations: ["vendor"],
    });

    if (!item) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }

    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
    const vendorRepo = AppDataSource.getRepository(Vendor);
    
    let vendors = [];
    try {
      vendors = await itemVendorRepo.find({
        where: { itemId },
        relations: ["vendor"],
        order: { isPrimary: "DESC", unitPrice: "ASC" },
      });
    } catch (err: any) {
      // Check if error is due to table not existing
      if (err?.message?.includes("doesn't exist") || err?.code === "ER_NO_SUCH_TABLE") {
        console.warn("[ItemVendor] Table 'item_vendors' does not exist yet.");
        vendors = []; // Continue to check for item's primary vendor
      } else {
        throw err; // Re-throw if it's a different error
      }
    }

    // Enforce a single primary vendor in ItemVendor table (if duplicates exist)
    const primaryFromItemVendors = vendors.filter(v => v.isPrimary);
    if (primaryFromItemVendors.length > 1) {
      const keepPrimary = primaryFromItemVendors[0];
      const demoteIds = primaryFromItemVendors.slice(1).map(v => v.id);
      if (demoteIds.length > 0) {
        await itemVendorRepo.update({ id: In(demoteIds) }, { isPrimary: false });
        vendors = vendors.map(v => (demoteIds.includes(v.id) ? { ...v, isPrimary: false } : v));
      }
    }

    // Convert ItemVendor records to response format
    const vendorMap = new Map<number, any>();
    vendors.forEach(iv => {
      vendorMap.set(iv.vendor.id, {
        id: iv.id,
        vendorId: iv.vendor.id,
        vendorName: iv.vendor.vendorName,
        vendorCode: iv.vendor.vendorCode,
        location: iv.vendor.address ? iv.vendor.address.split(',')[0] : '',
        unitPrice: Number(iv.unitPrice),
        leadTimeDays: iv.leadTimeDays,
        isPrimary: iv.isPrimary,
        minimumOrderQuantity: iv.minimumOrderQuantity,
        notes: iv.notes,
        fromItemVendor: true,
      });
    });

    const hasPrimaryFromItemVendors = vendors.some(v => v.isPrimary);

    // If item has a primary vendor (from item creation) and it's not already in the list, add it
    if (item.vendorId && item.vendor && !vendorMap.has(item.vendor.id)) {
      // Get full vendor details if needed
      const primaryVendor = await vendorRepo.findOne({ where: { id: item.vendor.id } });
      if (primaryVendor) {
        vendorMap.set(primaryVendor.id, {
          id: null, // No ItemVendor record ID since it's from item.vendorId
          vendorId: primaryVendor.id,
          vendorName: primaryVendor.vendorName,
          vendorCode: primaryVendor.vendorCode,
          location: primaryVendor.address ? primaryVendor.address.split(',')[0] : '',
          unitPrice: item.perUnitPrice || item.default_unit_price || 0,
          leadTimeDays: primaryVendor.lead_time_days || item.lead_time_days || null,
          isPrimary: !hasPrimaryFromItemVendors, // Only primary if no ItemVendor primary exists
          minimumOrderQuantity: null,
          notes: null,
          fromItemVendor: false, // This vendor comes from item.vendorId, not ItemVendor table
        });
      }
    }

    // Convert map to array and sort: primary first, then by unit price
    const vendorsArray = Array.from(vendorMap.values()).sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      return a.unitPrice - b.unitPrice;
    });

    // If no vendors found and no item vendor, return helpful message
    if (vendorsArray.length === 0 && vendors.length === 0) {
      return res.json({
        ok: true,
        vendors: [],
        message: "Vendor table not initialized. Add a vendor to create it.",
      });
    }

    res.json({
      ok: true,
      vendors: vendorsArray,
    });
  } catch (err: any) {
    console.error("Error fetching item vendors:", err);
    res.status(500).json({ 
      ok: false, 
      message: "Error fetching item vendors",
      error: process.env.NODE_ENV === 'development' ? err?.message : undefined
    });
  }
};

/**
 * POST add vendor to item
 * POST /api/items/:itemId/vendors
 */
export const addItemVendor = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const { vendorId, unitPrice: bodyUnitPrice, unitCost, leadTimeDays, isPrimary, minimumOrderQuantity, moq, notes, vendorPartNumber } =
      req.body;

    const unitPriceRaw = bodyUnitPrice ?? unitCost;
    if (!vendorId || unitPriceRaw === undefined || unitPriceRaw === null || unitPriceRaw === "") {
      return res.status(400).json({ ok: false, message: "Vendor ID and unit price are required" });
    }
    const unitPrice = Number(unitPriceRaw);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ ok: false, message: "Unit price must be a valid number" });
    }

    const moqRaw = minimumOrderQuantity ?? moq;
    const resolvedNotes =
      notes ??
      (vendorPartNumber ? `Supplier P/N: ${String(vendorPartNumber).trim()}` : null);

    const itemRepo = AppDataSource.getRepository(Item);
    const vendorRepo = AppDataSource.getRepository(Vendor);
    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);

    // Verify item exists
    const item = await itemRepo.findOne({ where: { id: itemId } });
    if (!item) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }

    // Verify vendor exists
    const vendor = await vendorRepo.findOne({ where: { id: vendorId } });
    if (!vendor) {
      return res.status(404).json({ ok: false, message: "Vendor not found" });
    }

    // Check if vendor already exists for this item
    const existing = await itemVendorRepo.findOne({
      where: { itemId, vendorId },
    });

    if (existing) {
      return res.status(400).json({ ok: false, message: "Vendor already added to this item" });
    }

    // If setting as primary, unset other primary vendors
    if (isPrimary) {
      await itemVendorRepo.update(
        { itemId, isPrimary: true },
        { isPrimary: false }
      );
    }

    // Create new item vendor
    const itemVendor = itemVendorRepo.create({
      itemId,
      vendorId,
      unitPrice,
      leadTimeDays: leadTimeDays ? Number(leadTimeDays) : null,
      isPrimary: Boolean(isPrimary),
      minimumOrderQuantity: moqRaw != null && moqRaw !== "" ? Number(moqRaw) : null,
      notes: resolvedNotes || null,
    });

    const saved = await itemVendorRepo.save(itemVendor);

    // Load with relations
    const result = await itemVendorRepo.findOne({
      where: { id: saved.id },
      relations: ["vendor"],
    });

    res.json({
      ok: true,
      vendor: {
        id: result!.id,
        vendorId: result!.vendor.id,
        vendorName: result!.vendor.vendorName,
        vendorCode: result!.vendor.vendorCode,
        location: result!.vendor.address ? result!.vendor.address.split(',')[0] : '',
        unitPrice: Number(result!.unitPrice),
        leadTimeDays: result!.leadTimeDays,
        isPrimary: result!.isPrimary,
        minimumOrderQuantity: result!.minimumOrderQuantity,
        notes: result!.notes,
      },
    });
  } catch (err) {
    console.error("Error adding item vendor:", err);
    res.status(500).json({ ok: false, message: "Error adding item vendor" });
  }
};

/**
 * PUT update item vendor
 * PUT /api/items/:itemId/vendors/:vendorId
 */
export const updateItemVendor = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    const vendorId = Number(req.params.vendorId);
    
    if (Number.isNaN(itemId) || Number.isNaN(vendorId)) {
      return res.status(400).json({ ok: false, message: "Invalid item or vendor id" });
    }

    const { unitPrice: bodyUnitPrice, unitCost, leadTimeDays, isPrimary, minimumOrderQuantity, moq, notes, vendorPartNumber } =
      req.body;
    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);

    const itemVendor = await itemVendorRepo.findOne({
      where: { itemId, vendorId },
      relations: ["vendor"],
    });

    if (!itemVendor) {
      return res.status(404).json({ ok: false, message: "Item vendor not found" });
    }

    // If setting as primary, unset other primary vendors
    if (isPrimary !== undefined && isPrimary !== itemVendor.isPrimary) {
      if (isPrimary) {
        await itemVendorRepo.update(
          { itemId, isPrimary: true },
          { isPrimary: false }
        );
      }
      itemVendor.isPrimary = isPrimary;
    }

    if (bodyUnitPrice !== undefined || unitCost !== undefined) {
      const raw = bodyUnitPrice ?? unitCost;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        return res.status(400).json({ ok: false, message: "Unit price must be a valid number" });
      }
      itemVendor.unitPrice = n;
    }
    if (leadTimeDays !== undefined) itemVendor.leadTimeDays = leadTimeDays ? Number(leadTimeDays) : null;
    const moqRaw = minimumOrderQuantity ?? moq;
    if (moqRaw !== undefined) {
      itemVendor.minimumOrderQuantity = moqRaw != null && moqRaw !== "" ? Number(moqRaw) : null;
    }
    if (notes !== undefined) itemVendor.notes = notes || null;
    else if (vendorPartNumber !== undefined) {
      itemVendor.notes = vendorPartNumber
        ? `Supplier P/N: ${String(vendorPartNumber).trim()}`
        : null;
    }

    await itemVendorRepo.save(itemVendor);

    res.json({
      ok: true,
      vendor: {
        id: itemVendor.id,
        vendorId: itemVendor.vendor.id,
        vendorName: itemVendor.vendor.vendorName,
        vendorCode: itemVendor.vendor.vendorCode,
        location: itemVendor.vendor.address ? itemVendor.vendor.address.split(',')[0] : '',
        unitPrice: Number(itemVendor.unitPrice),
        leadTimeDays: itemVendor.leadTimeDays,
        isPrimary: itemVendor.isPrimary,
        minimumOrderQuantity: itemVendor.minimumOrderQuantity,
        notes: itemVendor.notes,
      },
    });
  } catch (err) {
    console.error("Error updating item vendor:", err);
    res.status(500).json({ ok: false, message: "Error updating item vendor" });
  }
};

/**
 * DELETE remove vendor from item
 * DELETE /api/items/:itemId/vendors/:vendorId
 */
export const deleteItemVendor = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    const vendorId = Number(req.params.vendorId);
    
    if (Number.isNaN(itemId) || Number.isNaN(vendorId)) {
      return res.status(400).json({ ok: false, message: "Invalid item or vendor id" });
    }

    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
    const result = await itemVendorRepo.delete({ itemId, vendorId });

    if (result.affected === 0) {
      return res.status(404).json({ ok: false, message: "Item vendor not found" });
    }

    res.json({ ok: true, message: "Vendor removed from item" });
  } catch (err) {
    console.error("Error deleting item vendor:", err);
    res.status(500).json({ ok: false, message: "Error deleting item vendor" });
  }
};

