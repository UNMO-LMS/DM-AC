import { Request, Response } from "express";
import { InventoryService } from "../services/InventoryService";

export const inventoryController = {
  /**
   * GET /api/inventory/check-availability?itemId=X&quantity=N
   * Checks uncommitted available stock (OnHand - Reserved) for a given catalog item.
   */
  async checkAvailability(req: Request, res: Response) {
    try {
      const itemId = Number(req.query.itemId);
      const requestedQty = Number(req.query.quantity || 1);

      if (!itemId || isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "Valid itemId parameter is required" });
      }

      const details = await InventoryService.getAvailableStockDetails(itemId);
      const hasSufficientStock = details.quantityAvailable >= requestedQty;

      return res.json({
        ok: true,
        ...details,
        requestedQuantity: requestedQty,
        hasSufficientStock,
      });
    } catch (err: any) {
      console.error("[InventoryController] Error checking availability:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to check stock availability" });
    }
  },

  async getAvailableStock(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      if (!itemId || isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "Valid itemId parameter is required" });
      }

      const details = await InventoryService.getAvailableStockDetails(itemId);
      return res.json({
        ok: true,
        physicalOnHand: details.quantityOnHand,
        reserved: details.quantityReserved,
        available: details.quantityAvailable,
      });
    } catch (err: any) {
      console.error("[InventoryController] Error fetching available stock:", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to fetch stock details" });
    }
  },
};
