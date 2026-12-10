import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { ItemInventory } from "../entity/ItemInventory";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { ItemVendor } from "../entity/ItemVendor";
import { In } from "typeorm";
import { BOMExplosionService } from "../services/bomExplosionService";
import { computeDemandAggregation } from "../services/purchasePlanningService";

/**
 * GET Enhanced Purchase Recommendations (MRP-based)
 * GET /api/purchasing/recommendations
 * Only shows Buy items with demand from Production Jobs (BOM explosion) + direct SO demand
 */
export const getPurchaseRecommendations = async (req: Request, res: Response) => {
  try {
    const itemRepo = AppDataSource.getRepository(Item);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    // Filter ONLY Buy items (Make items never appear in Purchase Planning)
    const buyTypes = ["Buy Sell", "Buy Only", "Buy Lot Tracked"];
    const items = await itemRepo.find({
      relations: ["vendor"],
      where: {
        status: "Active",
        item_type: In(buyTypes),
        isGroup: false,
      },
    });

    if (items.length === 0) {
      console.warn(`[PurchasePlanning] ⚠️ WARNING: No Buy items found! Items must be marked as "Buy Only", "Buy Sell", or "Buy Lot Tracked" to appear in Purchase Planning.`);
      console.warn(`[PurchasePlanning] Check your items: Wood Plank and Steel Screw must have item_type = 'Buy Only' or 'Buy Sell'`);
    }

    const recommendations = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const item of items) {
      // Get current inventory
      const inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: null },
      });

      const onHand = inventory?.quantityOnHand || 0;
      const minimumStock = item.minimum_stock_level || 0;

      // Calculate demand from BOM explosion (Production Jobs)
      let productionJobDemand = 0;
      let jobDemandSources: Array<any> = [];
      
      try {
        const bomResult = await BOMExplosionService.getTotalComponentDemand(item.id);
        productionJobDemand = bomResult.totalDemand || 0;
        jobDemandSources = bomResult.demandSources || [];
      } catch (bomErr: any) {
        console.error(`[PurchasePlanning] Error calculating BOM explosion for ${item.itemName}:`, bomErr);
        // Continue processing other items even if one fails
        productionJobDemand = 0;
        jobDemandSources = [];
      }

      // Calculate direct Sales Order demand (for Buy + Sell items)
      const activeSalesOrders = await soRepo.find({
        where: {
          status: In(["Pending", "In Progress", "Ordered"]),
        },
      });

      const activeSOIds = activeSalesOrders.map(so => so.id);
      let directSODemand = 0;
      const soDemandSources: Array<{
        type: "SO";
        sourceId: number;
        quantity: number;
        dueDate: string | null;
      }> = [];

      if (activeSOIds.length > 0) {
        const soItems = await soItemRepo.find({
          where: {
            itemId: item.id,
            salesOrder: { id: In(activeSOIds) },
          },
          relations: ["salesOrder"],
        });

        directSODemand = soItems.reduce((sum, soi) => {
          const qty = soi.quantity || 0;
          soDemandSources.push({
            type: "SO",
            sourceId: soi.salesOrder.id,
            quantity: qty,
            dueDate: soi.delivery_due_date,
          });
          return sum + qty;
        }, 0);
      }

      // Calculate allocated (reserved in Draft/Pending POs)
      let allocated = 0;
      try {
        allocated = await BOMExplosionService.getAllocatedQuantity(item.id);
      } catch (allocErr: any) {
        console.error(`[PurchasePlanning] Error calculating allocated quantity for ${item.itemName}:`, allocErr);
        allocated = 0; // Default to 0 on error
      }

      // Calculate available
      const available = Math.max(0, onHand - allocated);

      // Calculate incoming from Purchase Orders with "Ordered" status only
      let incoming = 0;
      try {
        const poItems = await poItemRepo
          .createQueryBuilder("poi")
          .leftJoin("poi.purchaseOrder", "po")
          .where("poi.item_id = :itemId", { itemId: item.id })
          .andWhere("po.status = :status", { status: "Ordered" })
          .andWhere("(po.receivingStatus IS NULL OR po.receivingStatus = 'Partial')")
          .getMany();
        incoming = poItems.reduce((sum, poi) => sum + (poi.orderQuantity || 0), 0);
      } catch (err: any) {
        console.error(`[PurchasePlanning] Error calculating incoming for ${item.itemName}:`, err);
        incoming = 0;
      }

      // Calculate total demand (exclude minimum stock - it's a safety buffer, not actual demand)
      const totalDemand = directSODemand + productionJobDemand;

      // Calculate To-Buy (include minimum stock as a requirement)
      const toBuy = Math.max(0, (totalDemand + minimumStock) - (onHand + incoming - allocated));

      console.log(`[PurchasePlanning] Item ${item.itemName}: onHand=${onHand}, directSODemand=${directSODemand}, productionJobDemand=${productionJobDemand}, minimumStock=${minimumStock}, totalDemand=${totalDemand}, incoming=${incoming}, allocated=${allocated}, toBuy=${toBuy}`);

      // Always include items with Production Job demand, even if toBuy = 0
      // This ensures visibility of items needed for production
      const shouldInclude = toBuy > 0 || productionJobDemand > 0 || directSODemand > 0 || onHand < minimumStock;
      
      if (!shouldInclude) {
        console.log(`[PurchasePlanning] Skipping ${item.itemName}: no demand and sufficient stock`);
        continue;
      }
      
      console.log(`[PurchasePlanning] ✓ Including ${item.itemName}: toBuy=${toBuy}, productionJobDemand=${productionJobDemand}, directSODemand=${directSODemand}, onHand=${onHand} < minStock=${minimumStock}`);

      // Calculate timing issues
      let timingIssue = false;
      let timingIssueReason = "";

      const leadTimeDays = item.lead_time_days || 0;
      const requiredDate = new Date(today);
      requiredDate.setDate(requiredDate.getDate() + leadTimeDays);

      // Check if any Production Job needs this item before lead time
      let activeJobs;
      try {
        activeJobs = await jobRepo.find({
          where: { 
            status: "Active",
            job_type: "Production" as any
          },
          relations: ["item"],
        });
      } catch (err: any) {
        // If job_type column doesn't exist, get all active jobs
        console.warn("[PurchasePlanning] job_type column may not exist");
        activeJobs = await jobRepo.find({
          where: { status: "Active" },
          relations: ["item"],
        });
        // Filter in memory if possible
        if (activeJobs.length > 0 && 'job_type' in activeJobs[0]) {
          activeJobs = activeJobs.filter(job => (job as any).job_type === "Production");
        }
      }

      for (const job of activeJobs) {
        if (!job.due_date || !job.item?.itemId) continue;

        const jobDate = new Date(job.due_date);
        if (jobDate < requiredDate) {
          timingIssue = true;
          timingIssueReason = `Production Job ${job.id} requires item before lead time`;
          break;
        }
      }

      // Calculate priority
      let priority: "high" | "medium" | "low" = "low";
      if (onHand < minimumStock || timingIssue || (toBuy > 0 && productionJobDemand > 0)) {
        priority = "high";
      } else if (onHand < minimumStock * 1.5 || totalDemand > 0) {
        priority = "medium";
      }

      // Get recommended vendor and unit cost
      let recommendedVendor = null;
      let unitCost = 0;
      
      if (item.vendor) {
        recommendedVendor = {
          id: item.vendor.id,
          name: item.vendor.vendorName,
          speciality: item.vendor.speciality,
        };
      }
      
      // Calculate unit cost: priority order
      // 1. Item's perUnitPrice or default_unit_price
      if (item.perUnitPrice && item.perUnitPrice > 0) {
        unitCost = Number(item.perUnitPrice);
      } else if (item.default_unit_price && item.default_unit_price > 0) {
        unitCost = Number(item.default_unit_price);
      } else {
        // 2. Average from historical purchase orders
        const historicalPOItems = await poItemRepo.find({
          where: { itemId: item.id },
          relations: ["purchaseOrder", "purchaseOrder.vendor"],
          take: 10,
          order: { id: "DESC" },
        });

        if (historicalPOItems.length > 0) {
          // Calculate average unit price from recent POs
          const validPrices = historicalPOItems
            .map(poi => poi.unitPrice ? Number(poi.unitPrice) : 0)
            .filter(price => price > 0);
          
          if (validPrices.length > 0) {
            unitCost = validPrices.reduce((sum, price) => sum + price, 0) / validPrices.length;
          }
          
          // Also get recommended vendor from history if not set
          if (!recommendedVendor) {
            const vendorCounts = new Map<number, { count: number; vendor: any }>();
            historicalPOItems.forEach(poi => {
              if (poi.purchaseOrder?.vendor) {
                const vendorId = poi.purchaseOrder.vendor.id;
                const current = vendorCounts.get(vendorId) || { count: 0, vendor: poi.purchaseOrder.vendor };
                vendorCounts.set(vendorId, { count: current.count + 1, vendor: current.vendor });
              }
            });

            const mostUsed = Array.from(vendorCounts.values())
              .sort((a, b) => b.count - a.count)[0];
            if (mostUsed) {
              recommendedVendor = {
                id: mostUsed.vendor.id,
                name: mostUsed.vendor.vendorName,
                speciality: mostUsed.vendor.speciality,
              };
            }
          }
        }
      }
      
      // Calculate total cost
      const totalCost = unitCost * toBuy;

      // Combine demand sources
      const allDemandSources = [
        ...soDemandSources,
        ...jobDemandSources.map(ds => ({
          type: ds.type,
          sourceId: ds.sourceId,
          quantity: ds.quantity,
          dueDate: ds.dueDate || ds.startDate,
        })),
      ];

      recommendations.push({
        itemId: item.id,
        itemName: item.itemName,
        itemIdCode: item.itemId,
        itemImage: item.itemImage,
        onHand,
        minimumStock,
        allocated,
        available,
        demand: {
          directSO: directSODemand,
          productionJobs: productionJobDemand,
          minimumStock,
          total: totalDemand,
        },
        incoming,
        toBuy,
        unitCost: Number(unitCost.toFixed(2)),
        totalCost: Number(totalCost.toFixed(2)),
        timingIssue,
        timingIssueReason,
        priority,
        recommendedVendor,
        leadTime: item.lead_time_days || null,
        unitOfMeasure: item.unit_of_measure || "Pieces",
        itemType: item.item_type,
        location: item.location,
        demandSources: allDemandSources,
      });
    }

    // Sort by priority (high first) then by toBuy
    recommendations.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      }
      return b.toBuy - a.toBuy;
    });

    // Calculate summary
    const purchaseRecommended = recommendations.filter(r => r.toBuy > 0);
    const timingIssues = recommendations.filter(r => r.timingIssue);
    const highPriority = recommendations.filter(r => r.priority === "high");
    const noActionNeeded = recommendations.filter(r => r.toBuy <= 0 && r.onHand >= r.minimumStock);

    const totalCost = purchaseRecommended.reduce((sum, r) => {
      return sum + (r.totalCost || 0);
    }, 0);

    const highPriorityCost = highPriority.reduce((sum, r) => {
      return sum + (r.totalCost || 0);
    }, 0);

    console.log(`[PurchasePlanning] Returning ${recommendations.length} recommendations`);
    console.log(`[PurchasePlanning] Summary: ${purchaseRecommended.length} to buy, ${timingIssues.length} timing issues, ${highPriority.length} high priority`);

    res.json({
      ok: true,
      recommendations,
      summary: {
        purchaseRecommended: purchaseRecommended.length,
        purchaseRecommendedCost: totalCost,
        timingIssues: timingIssues.length,
        highPriority: highPriority.length,
        highPriorityCost,
        noActionNeeded: noActionNeeded.length,
        total: recommendations.length,
      },
    });
  } catch (err: any) {
    console.error("[PurchasePlanning] ERROR fetching purchase recommendations:", err);
    console.error("[PurchasePlanning] Error stack:", err?.stack);
    console.error("[PurchasePlanning] Error message:", err?.message);
    res.status(500).json({ 
      ok: false, 
      message: "Error fetching purchase recommendations",
      error: process.env.NODE_ENV === 'development' ? err?.message : undefined
    });
  }
};

/**
 * GET Purchase Recommendations Grouped by Material Type
 * GET /api/purchasing/recommendations/by-material-type
 */
export const getRecommendationsByMaterialType = async (req: Request, res: Response) => {
  try {
    const itemRepo = AppDataSource.getRepository(Item);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const soRepo = AppDataSource.getRepository(SalesOrder);

    // Get all items
    const items = await itemRepo.find({
      relations: ["vendor"],
      where: { status: "Active", isGroup: false },
    });

    const recommendations = [];

    for (const item of items) {
      const inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: null },
      });

      const currentStock = inventory?.quantityOnHand || 0;
      const minimumStock = item.minimum_stock_level || 0;

      if (minimumStock === 0) continue;

      const activeSalesOrders = await soRepo.find({
        where: {
          status: In(["Pending", "In Progress", "Ordered"]),
        },
      });

      const activeSOIds = activeSalesOrders.map(so => so.id);
      let pendingDemand = 0;
      if (activeSOIds.length > 0) {
        const soItems = await soItemRepo.find({
          where: {
            itemId: item.id,
            salesOrder: { id: In(activeSOIds) },
          },
        });
        pendingDemand = soItems.reduce((sum, soi) => sum + (soi.quantity || 0), 0);
      }

      const activePurchaseOrders = await poRepo.find({
        where: {
          status: In(["Draft", "Pending", "Ordered"]),
          receivingStatus: In([null, "Partial"]),
        },
      });

      const activePOIds = activePurchaseOrders.map(po => po.id);
      let pendingIncoming = 0;
      if (activePOIds.length > 0) {
        const poItems = await poItemRepo.find({
          where: {
            itemId: item.id,
            poId: In(activePOIds),
          },
        });
        pendingIncoming = poItems.reduce((sum, poi) => sum + (poi.orderQuantity || 0), 0);
      }

      const recommendedQty = Math.max(0, (minimumStock + pendingDemand) - (currentStock + pendingIncoming));

      if (recommendedQty <= 0) continue;

      let urgency: "high" | "medium" | "low" = "low";
      if (currentStock < minimumStock) {
        urgency = "high";
      } else if (currentStock < minimumStock * 1.5) {
        urgency = "medium";
      }

      let recommendedVendor = null;
      if (item.vendor) {
        recommendedVendor = {
          id: item.vendor.id,
          name: item.vendor.vendorName,
          speciality: item.vendor.speciality,
        };
      } else {
        const historicalPOItems = await poItemRepo.find({
          where: { itemId: item.id },
          relations: ["purchaseOrder", "purchaseOrder.vendor"],
          take: 10,
        });

        if (historicalPOItems.length > 0) {
          const vendorCounts = new Map<number, { count: number; vendor: any }>();
          historicalPOItems.forEach(poi => {
            if (poi.purchaseOrder?.vendor) {
              const vendorId = poi.purchaseOrder.vendor.id;
              const current = vendorCounts.get(vendorId) || { count: 0, vendor: poi.purchaseOrder.vendor };
              vendorCounts.set(vendorId, { count: current.count + 1, vendor: current.vendor });
            }
          });

          const mostUsed = Array.from(vendorCounts.values())
            .sort((a, b) => b.count - a.count)[0];
          if (mostUsed) {
            recommendedVendor = {
              id: mostUsed.vendor.id,
              name: mostUsed.vendor.vendorName,
              speciality: mostUsed.vendor.speciality,
            };
          }
        }
      }

      const leadTime = item.lead_time_days || null;

      recommendations.push({
        itemId: item.id,
        itemName: item.itemName,
        itemIdCode: item.itemId,
        currentStock,
        minimumStock,
        pendingDemand,
        pendingIncoming,
        recommendedQty,
        urgency,
        recommendedVendor,
        leadTime,
        unitOfMeasure: item.unit_of_measure || "Pieces",
        itemType: item.item_type,
        location: item.location,
      });
    }

    recommendations.sort((a, b) => {
      const urgencyOrder = { high: 3, medium: 2, low: 1 };
      if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
        return urgencyOrder[b.urgency] - urgencyOrder[a.urgency];
      }
      return b.recommendedQty - a.recommendedQty;
    });

    // Group by item type
    const grouped = recommendations.reduce((acc: any, rec: any) => {
      const type = rec.itemType || "Other";
      if (!acc[type]) {
        acc[type] = [];
      }
      acc[type].push(rec);
      return acc;
    }, {});

    res.json({
      ok: true,
      grouped,
      recommendations,
      summary: {
        total: recommendations.length,
        high: recommendations.filter((r: any) => r.urgency === "high").length,
        medium: recommendations.filter((r: any) => r.urgency === "medium").length,
        low: recommendations.filter((r: any) => r.urgency === "low").length,
      },
    });
  } catch (err) {
    console.error("Error grouping recommendations:", err);
    res.status(500).json({ ok: false, message: "Error grouping recommendations" });
  }
};

/**
 * GET Item Purchase Planning Details
 * GET /api/purchasing/item/:itemId/details
 * Returns detailed breakdown for a specific item including demand sources, incoming, and graph data
 */
export const getItemPurchasePlanningDetails = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    const purchaseOrderId = req.query.purchaseOrderId != null ? Number(req.query.purchaseOrderId) : null;
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    console.log(`[PurchasePlanning] Fetching details for item ${itemId}` + (purchaseOrderId ? ` (PO context: ${purchaseOrderId})` : ""));

    const itemRepo = AppDataSource.getRepository(Item);
    const inventoryRepo = AppDataSource.getRepository(ItemInventory);
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
    const poRepo = AppDataSource.getRepository(PurchaseOrder);
    const soRepo = AppDataSource.getRepository(SalesOrder);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    let item;
    try {
      item = await itemRepo.findOne({
        where: { id: itemId },
        relations: ["vendor"],
      });
    } catch (err: any) {
      console.error("[PurchasePlanning] Error fetching item:", err);
      return res.status(500).json({ ok: false, message: `Error fetching item: ${err?.message || 'Unknown error'}` });
    }

    if (!item) {
      return res.status(404).json({ ok: false, message: "Item not found" });
    }

    console.log(`[PurchasePlanning] Item found: ${item.itemName}`);

    // Get current inventory
    let inventory;
    try {
      inventory = await inventoryRepo.findOne({
        where: { itemId: item.id, locationId: null },
      });
    } catch (err: any) {
      console.error("[PurchasePlanning] Error fetching inventory:", err);
      inventory = null;
    }

    const onHand = inventory?.quantityOnHand || 0;
    const minimumStock = item.minimum_stock_level || 0;

    // Get component demand from BOM explosion
    let productionJobDemand = 0;
    let jobDemandSources: any[] = [];
    try {
      const bomResult = await BOMExplosionService.getTotalComponentDemand(item.id);
      productionJobDemand = bomResult.totalDemand || 0;
      jobDemandSources = bomResult.demandSources || [];
    } catch (err: any) {
      console.error("[PurchasePlanning] Error in BOM explosion:", err);
      // Continue with zero demand if BOM explosion fails
    }

    // Get direct SO demand
    let activeSalesOrders = [];
    try {
      activeSalesOrders = await soRepo.find({
        where: {
          status: In(["Pending", "In Progress", "Ordered"]),
        },
      });
    } catch (err: any) {
      console.error("[PurchasePlanning] Error fetching sales orders:", err);
      activeSalesOrders = [];
    }

    const activeSOIds = activeSalesOrders.map(so => so.id);
    let directSODemand = 0;
    const soDemandSources: Array<{
      type: "SO";
      sourceId: number;
      sourceNumber: string;
      quantity: number;
      dueDate: string | null;
    }> = [];

    if (activeSOIds.length > 0) {
      try {
        const soItems = await soItemRepo.find({
          where: {
            itemId: item.id,
            salesOrder: { id: In(activeSOIds) },
          },
          relations: ["salesOrder"],
        });

        directSODemand = soItems.reduce((sum, soi) => {
          const qty = soi.quantity || 0;
          if (soi.salesOrder) {
            soDemandSources.push({
              type: "SO",
              sourceId: soi.salesOrder.id,
              sourceNumber: soi.salesOrder.sales_order_number || `SO-${soi.salesOrder.id}`,
              quantity: qty,
              dueDate: soi.delivery_due_date,
            });
          }
          return sum + qty;
        }, 0);
      } catch (err: any) {
        console.error("[PurchasePlanning] Error fetching sales order items:", err);
        // Continue with zero demand
      }
    }

    // When viewing in context of a specific PO that is linked to an SO/Job, restrict demand to that SO (and optionally that job) only
    if (purchaseOrderId != null && !Number.isNaN(purchaseOrderId)) {
      try {
        const linkedPo = await poRepo.findOne({
          where: { id: purchaseOrderId },
          select: ["id", "salesOrderId", "salesOrderItemJobId"],
        });
        if (linkedPo?.salesOrderId != null) {
          const soId = linkedPo.salesOrderId;
          const filteredSo = soDemandSources.filter((ds) => ds.sourceId === soId);
          soDemandSources.length = 0;
          soDemandSources.push(...filteredSo);
          directSODemand = soDemandSources.reduce((sum, ds) => sum + ds.quantity, 0);
        }
        if (linkedPo?.salesOrderItemJobId != null) {
          const jobId = linkedPo.salesOrderItemJobId;
          const filteredJob = jobDemandSources.filter((ds: any) => ds.sourceId === jobId || ds.jobId === jobId);
          jobDemandSources.length = 0;
          jobDemandSources.push(...filteredJob);
          productionJobDemand = jobDemandSources.reduce((sum: number, ds: any) => sum + (ds.quantity || 0), 0);
        }
      } catch (err: any) {
        console.warn("[PurchasePlanning] PO-context filter failed:", err);
      }
    }

    // Get allocated
    let allocated = 0;
    try {
      allocated = await BOMExplosionService.getAllocatedQuantity(item.id);
    } catch (err: any) {
      console.error("[PurchasePlanning] Error getting allocated quantity:", err);
      allocated = 0; // Default to 0 if calculation fails
    }
    const available = Math.max(0, onHand - allocated);

    // Get incoming from POs (matching items inventory logic)
    let incoming = 0;
    const incomingBreakdown: Array<{
      poId: number;
      poNumber: string;
      vendorName: string;
      quantity: number;
      expectedDate: string | null;
      status: string;
      grnId?: number | null;
      grnMissing?: boolean;
    }> = [];

    try {
      const poItems = await poItemRepo
        .createQueryBuilder("poi")
        .leftJoinAndSelect("poi.purchaseOrder", "po")
        .leftJoinAndSelect("po.vendor", "vendor")
        .where("poi.item_id = :itemId", { itemId: item.id })
        .andWhere("po.status IN (:...statuses)", { statuses: ["Ordered", "Received"] })
        .andWhere("(po.receivingStatus IS NULL OR po.receivingStatus IN ('Partial', 'Received'))")
        .getMany();
      const poIds = poItems
        .map((poi) => poi.purchaseOrder?.id)
        .filter((id): id is number => Boolean(id));
      const grnRepo = AppDataSource.getRepository(GoodsReceipt);
      let grnMap = new Map<number, GoodsReceipt>();
      if (poIds.length) {
        try {
          const grnList = await grnRepo.find({ where: { poId: In(poIds) } });
          grnMap = new Map(grnList.map((grn) => [grn.poId, grn]));
        } catch (err) {
          console.warn("[PurchasePlanning] GRN lookup failed:", err);
        }
      }

      incoming = poItems.reduce((sum, poi) => {
        const orderQty = poi.orderQuantity || 0;
        if (poi.purchaseOrder) {
          const grn = grnMap.get(poi.purchaseOrder.id);
          const grnMissing = (poi.purchaseOrder.status || "").toLowerCase() === "received" && !grn;
          incomingBreakdown.push({
            poId: poi.purchaseOrder.id,
            poNumber: poi.purchaseOrder.poNumber || `PO#${String(poi.purchaseOrder.id).padStart(5, "0")}`,
            vendorName: poi.purchaseOrder.vendor?.vendorName || "N/A",
            quantity: orderQty,
            expectedDate: poi.expectedReceiveDate,
            status: poi.purchaseOrder.status || "Unknown",
            grnId: grn?.id || null,
            grnMissing,
          });
        }
        if ((poi.purchaseOrder?.status || "").toLowerCase() === "ordered") {
          return sum + orderQty;
        }
        return sum;
      }, 0);
    } catch (err: any) {
      console.error("[PurchasePlanning] Error calculating incoming for item details:", err);
      incoming = 0;
    }

    // Calculate total demand (exclude minimum stock - it's a safety buffer, not actual demand)
    const totalDemand = (directSODemand || 0) + (productionJobDemand || 0);
    // Calculate To-Buy (include minimum stock as a requirement)
    const toBuy = Math.max(0, (totalDemand + (minimumStock || 0)) - ((onHand || 0) + (incoming || 0) - (allocated || 0)));

    // Generate graph data (expected supply projection)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dates: string[] = [];
    const onHandProjection: number[] = [];
    let currentProjection = onHand;

    // Project 90 days forward
    for (let i = 0; i < 90; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() + i);
      dates.push(date.toISOString().split("T")[0]);

      // Add incoming events
      try {
        incomingBreakdown.forEach(po => {
          if (po && po.expectedDate) {
            try {
              const poDate = new Date(po.expectedDate);
              poDate.setHours(0, 0, 0, 0);
              if (poDate.getTime() === date.getTime()) {
                currentProjection += (po.quantity || 0);
              }
            } catch (dateErr) {
              console.warn("[PurchasePlanning] Error parsing PO date:", dateErr);
            }
          }
        });
      } catch (err) {
        console.warn("[PurchasePlanning] Error processing incoming events:", err);
      }

      // Subtract demand events
      try {
        soDemandSources.forEach(ds => {
          if (ds && ds.dueDate) {
            try {
              const demandDate = new Date(ds.dueDate);
              demandDate.setHours(0, 0, 0, 0);
              if (demandDate.getTime() === date.getTime()) {
                currentProjection = Math.max(0, currentProjection - (ds.quantity || 0));
              }
            } catch (dateErr) {
              console.warn("[PurchasePlanning] Error parsing SO date:", dateErr);
            }
          }
        });
      } catch (err) {
        console.warn("[PurchasePlanning] Error processing SO demand events:", err);
      }
      
      try {
        jobDemandSources.forEach(ds => {
          if (ds) {
            const demandDateValue = ds.dueDate || ds.startDate;
            if (demandDateValue) {
              try {
                const demandDate = new Date(demandDateValue);
                demandDate.setHours(0, 0, 0, 0);
                if (demandDate.getTime() === date.getTime()) {
                  currentProjection = Math.max(0, currentProjection - (ds.quantity || 0));
                }
              } catch (dateErr) {
                console.warn("[PurchasePlanning] Error parsing job date:", dateErr);
              }
            }
          }
        });
      } catch (err) {
        console.warn("[PurchasePlanning] Error processing job demand events:", err);
      }

      onHandProjection.push(currentProjection);
    }

    // Build source table for Expected Supply tab with proper expected on hand calculation
    const sourceTable: Array<{
      source: string;
      change: number;
      status: string;
      date: string | null;
      expectedOnHand: number;
      type: "PO" | "SO" | "Job";
      sourceId?: number; // For clickable POs and Jobs
      jobType?: string; // "Production" or "Scheduling" for jobs
      grnMissing?: boolean;
    }> = [];

    // Combine all events and calculate expected on hand chronologically
    const allEvents: Array<{
      source: string;
      change: number;
      status: string;
      date: string | null;
      type: "PO" | "SO" | "Job";
      sourceId?: number;
      jobType?: string; // "Production" or "Scheduling" for jobs
      grnMissing?: boolean;
    }> = [];

    // Add ALL purchase orders (not just active ones) to the source table
    // Query distinct Purchase Orders that have items matching this itemId
    // This ensures each PO appears only once, regardless of how many times it was edited
    let distinctPOs: any[] = [];
    
    try {
      // Use a subquery to get distinct PO IDs that have items for this item
      const distinctPOIds = await poItemRepo
        .createQueryBuilder("poi")
        .select("DISTINCT poi.po_id", "poId")
        .where("poi.item_id = :itemId", { itemId: item.id })
        .getRawMany();

      const poIds = distinctPOIds.map((row: any) => row.poId).filter((id: any) => id != null);
      
      if (poIds.length > 0) {
        // Fetch the actual Purchase Orders with their items filtered by itemId
        const poRepoForTable = AppDataSource.getRepository(PurchaseOrder);
        distinctPOs = await poRepoForTable
          .createQueryBuilder("po")
          .leftJoinAndSelect("po.items", "items", "items.item_id = :itemId", { itemId: item.id })
          .leftJoinAndSelect("po.vendor", "vendor")
          .where("po.id IN (:...poIds)", { poIds })
          .orderBy("po.updatedAt", "DESC")
          .addOrderBy("po.createdAt", "DESC")
          .getMany();
      }
    } catch (err: any) {
      console.error("[PurchasePlanning] Error fetching distinct POs for source table:", err);
      // Fallback to old method if query fails - use Set to ensure uniqueness
      try {
        const allPOItemsForTable = await poItemRepo.find({
          where: { itemId: item.id },
          relations: ["purchaseOrder", "purchaseOrder.vendor"],
          order: { createdAt: "DESC" },
        });
        
        // Use a Set to track unique PO IDs - this ensures no duplicates
        const seenPOIds = new Set<number>();
        allPOItemsForTable.forEach(poi => {
          if (poi && poi.purchaseOrder && !seenPOIds.has(poi.purchaseOrder.id)) {
            seenPOIds.add(poi.purchaseOrder.id);
            distinctPOs.push(poi.purchaseOrder);
          }
        });
      } catch (fallbackErr: any) {
        console.error("[PurchasePlanning] Fallback query also failed:", fallbackErr);
      }
    }

    const grnRepoForTable = AppDataSource.getRepository(GoodsReceipt);
    const grnTableMap = new Map<number, GoodsReceipt>();
    if (distinctPOs.length > 0) {
      const poIds = distinctPOs.map((po: any) => po.id).filter(Boolean);
      try {
        const grnList = await grnRepoForTable.find({ where: { poId: In(poIds) } });
        grnList.forEach((grn) => grnTableMap.set(grn.poId, grn));
      } catch (err) {
        console.warn("[PurchasePlanning] GRN table lookup failed:", err);
      }
    }

    // Process each distinct PO (one entry per PO, regardless of edits)
    distinctPOs.forEach((po: any) => {
      if (!po || !po.id) return;
      
      const poId = po.id;
      const poStatus = po.status || "Unknown";
      
      // Calculate total quantity for this item across all line items in this PO
      let totalQuantity = 0;
      if (po.items && Array.isArray(po.items)) {
        po.items.forEach((poItem: any) => {
          // Check if this item matches our item ID
          if (poItem && (poItem.itemId === item.id || poItem.item_id === item.id) && poItem.orderQuantity) {
            totalQuantity += Number(poItem.orderQuantity) || 0;
          }
        });
      }
      
      // If no items found in relation, try fetching directly
      if (totalQuantity === 0) {
        // This shouldn't happen, but as a safety measure, we could fetch items separately
        // For now, we'll skip POs with 0 quantity for this item
        return;
      }
      
      // Use updatedAt (latest edit date) from PurchaseOrder for the date field
      const latestDate = po.updatedAt?.toString() || 
                         (po as any).updated_at?.toString() ||
                         po.createdDate?.toString() || 
                         (po as any).created_at?.toString() || 
                         null;

      // Add to events (one entry per PO, no duplicates)
      const grnMissing = poStatus === "Received" && !grnTableMap.get(poId);
      allEvents.push({
        source: po.poNumber || (po as any).po_number || `PO#${String(po.id).padStart(5, "0")}`,
        change: totalQuantity,
        status: poStatus === "Draft" ? "Draft" : 
                poStatus === "Pending" ? "Pending" : 
                poStatus === "Approved" ? "Approved" : 
                poStatus === "Ordered" ? "Ordered" : 
                poStatus === "Received" ? "Received" : 
                poStatus === "Cancelled" ? "Cancelled" : 
                poStatus,
        date: latestDate,
        type: "PO",
        sourceId: poId, // PO ID for clicking
        grnMissing,
      });
    });

    // Add demand sources
    soDemandSources.forEach(so => {
      allEvents.push({
        source: `SO ${so.sourceNumber}`,
        change: -so.quantity,
        status: "Ordered",
        date: so.dueDate,
        type: "SO",
      });
    });

    // Get job statuses
    for (const job of jobDemandSources) {
      if (!job || !job.sourceId) continue; // Skip invalid jobs
      
      let jobStatus = "Not Started";
      let jobType: string | undefined = undefined;
      try {
        const jobEntity = await jobRepo.findOne({ where: { id: job.sourceId } });
        if (jobEntity) {
          jobStatus = jobEntity.status === "Active" ? "In Progress" : jobEntity.status || "Not Started";
          // Get job_type if available
          if ((jobEntity as any).job_type) {
            jobType = (jobEntity as any).job_type;
          }
        }
      } catch (err: any) {
        console.warn("[PurchasePlanning] Error fetching job status:", err);
        // Use default status
      }

      allEvents.push({
        source: `Job ${job.sourceId}`,
        change: -job.quantity,
        status: jobStatus,
        date: job.dueDate || job.startDate,
        type: "Job",
        sourceId: job.sourceId, // Job ID for clicking
        jobType: jobType, // Include job_type for routing
      });
    }

    // Sort by date
    allEvents.sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });

    // Calculate expected on hand for each event
    let runningOnHand = onHand;
    allEvents.forEach(event => {
      runningOnHand += event.change;
      sourceTable.push({
        source: event.source,
        change: event.change,
        status: event.status,
        date: event.date,
        expectedOnHand: Math.max(0, runningOnHand),
        type: event.type,
        sourceId: event.sourceId, // Include sourceId for clicking
        jobType: event.jobType, // Include job_type for routing
        grnMissing: event.grnMissing,
      });
    });

    // Get unit cost (same logic as recommendations)
    let unitCost = 0;
    if (item.perUnitPrice && item.perUnitPrice > 0) {
      unitCost = Number(item.perUnitPrice);
    } else if (item.default_unit_price && item.default_unit_price > 0) {
      unitCost = Number(item.default_unit_price);
    } else {
      const historicalPOItems = await poItemRepo.find({
        where: { itemId: item.id },
        relations: ["purchaseOrder", "purchaseOrder.vendor"],
        take: 10,
        order: { id: "DESC" },
      });

      if (historicalPOItems.length > 0) {
        const validPrices = historicalPOItems
          .map(poi => poi.unitPrice ? Number(poi.unitPrice) : 0)
          .filter(price => price > 0);
        
        if (validPrices.length > 0) {
          unitCost = validPrices.reduce((sum, price) => sum + price, 0) / validPrices.length;
        }
      }
    }

    // Get vendors from ItemVendor table (additional vendors added in Items & Inventory page)
    const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
    let itemVendors: ItemVendor[] = [];
    try {
      itemVendors = await itemVendorRepo.find({
        where: { itemId: item.id },
        relations: ["vendor"],
        order: { isPrimary: "DESC", id: "ASC" },
      });
    } catch (err: any) {
      console.error("[PurchasePlanning] Error fetching item vendors:", err);
    }

    // Get all vendors that have supplied this item (from historical purchase orders)
    let allHistoricalPOItems = [];
    try {
      allHistoricalPOItems = await poItemRepo.find({
        where: { itemId: item.id },
        relations: ["purchaseOrder", "purchaseOrder.vendor"],
        order: { id: "DESC" },
      });
    } catch (err: any) {
      console.error("Error fetching historical PO items:", err);
      console.error("Error details:", err?.message, err?.stack);
      // Continue with empty array if query fails
      allHistoricalPOItems = [];
    }

    // Group by vendor and calculate statistics
    const vendorMap = new Map<number, {
      vendor: any;
      prices: number[];
      orderCount: number;
      lastOrderDate: string | null;
    }>();

    try {
      allHistoricalPOItems.forEach(poi => {
        try {
          if (poi && poi.purchaseOrder && poi.purchaseOrder.vendor) {
            const vendorId = poi.purchaseOrder.vendor.id;
            if (!vendorId) return; // Skip if vendor ID is missing
            
            const existing = vendorMap.get(vendorId) || {
              vendor: poi.purchaseOrder.vendor,
              prices: [],
              orderCount: 0,
              lastOrderDate: null,
            };

            if (poi.unitPrice && poi.unitPrice > 0) {
              existing.prices.push(Number(poi.unitPrice));
            }
            existing.orderCount += 1;

            // Get most recent order date
            if (poi.purchaseOrder && (poi.purchaseOrder.createdAt || poi.purchaseOrder.createdDate)) {
              const poDateValue = poi.purchaseOrder.createdAt || poi.purchaseOrder.createdDate;
              if (poDateValue) {
                try {
                  const poDate = new Date(poDateValue).toISOString().split('T')[0];
                  if (!existing.lastOrderDate || poDate > existing.lastOrderDate) {
                    existing.lastOrderDate = poDate;
                  }
                } catch (dateErr) {
                  console.warn("Error parsing date:", dateErr);
                }
              }
            }

            vendorMap.set(vendorId, existing);
          }
        } catch (poiErr) {
          console.warn("Error processing PO item:", poiErr);
          // Continue with next item
        }
      });
    } catch (err) {
      console.error("Error processing historical PO items:", err);
      // Continue with empty vendor map
    }

    // Build vendors array - start with ItemVendor records (from Items & Inventory page)
    const vendorMapFromItemVendors = new Map<number, {
      vendor: any;
      unitPrice: number;
      leadTime: number;
      isPrimary: boolean;
    }>();

    itemVendors.forEach(iv => {
      if (iv.vendor) {
        vendorMapFromItemVendors.set(iv.vendor.id, {
          vendor: iv.vendor,
          unitPrice: Number(iv.unitPrice || 0),
          leadTime: iv.leadTimeDays || 0,
          isPrimary: iv.isPrimary || false,
        });
      }
    });

    // Build vendors array with calculated data
    const vendors: Array<{
      vendorId: number;
      vendorName: string;
      location: string;
      status: "Primary" | "Secondary";
      leadTime: number;
      unitCost: number;
      orderCount: number;
      lastOrderDate: string | null;
    }> = [];

    // Add explicit vendor from item if it exists and not already in ItemVendor
    if (item.vendor && !vendorMapFromItemVendors.has(item.vendor.id) && !vendorMap.has(item.vendor.id)) {
      vendorMap.set(item.vendor.id, {
        vendor: item.vendor,
        prices: [],
        orderCount: 0,
        lastOrderDate: null,
      });
    }

    // First, add vendors from ItemVendor table (these have specific unit prices and lead times)
    const vendorDataFromItemVendors = Array.from(vendorMapFromItemVendors.values()).map(iv => {
      try {
        if (!iv || !iv.vendor || !iv.vendor.id) {
          return null;
        }
        const location = iv.vendor.address ? iv.vendor.address.split(',')[0] : '';
        return {
          vendorId: iv.vendor.id,
          vendorName: iv.vendor.vendorName || 'Unknown Vendor',
          location: location,
          leadTime: iv.leadTime || 0,
          unitCost: iv.unitPrice || 0,
          orderCount: 0,
          lastOrderDate: null,
          isPrimary: iv.isPrimary,
          fromItemVendor: true,
        };
      } catch (err) {
        console.warn("Error processing ItemVendor data:", err);
        return null;
      }
    }).filter(v => v !== null) as Array<{
      vendorId: number;
      vendorName: string;
      location: string;
      leadTime: number;
      unitCost: number;
      orderCount: number;
      lastOrderDate: string | null;
      isPrimary: boolean;
      fromItemVendor: boolean;
    }>;

    // Convert historical PO vendors map to array and calculate averages
    const vendorDataFromPOs = Array.from(vendorMap.values())
      .filter(v => !vendorMapFromItemVendors.has(v.vendor.id)) // Skip vendors already in ItemVendor
      .map(v => {
        try {
          if (!v || !v.vendor || !v.vendor.id) {
            return null; // Skip invalid vendors
          }
          
          const avgPrice = v.prices.length > 0
            ? v.prices.reduce((sum, p) => sum + p, 0) / v.prices.length
            : (item.perUnitPrice || item.default_unit_price || 0);
          
          const leadTime = (v.vendor.lead_time_days !== null && v.vendor.lead_time_days !== undefined) 
            ? v.vendor.lead_time_days 
            : (item.lead_time_days || 0);
          const location = v.vendor.address ? v.vendor.address.split(',')[0] : '';

          return {
            vendorId: v.vendor.id,
            vendorName: v.vendor.vendorName || 'Unknown Vendor',
            location: location,
            leadTime: leadTime,
            unitCost: Number(avgPrice.toFixed(2)),
            orderCount: v.orderCount,
            lastOrderDate: v.lastOrderDate,
            isPrimary: item.vendorId === v.vendor.id,
            fromItemVendor: false,
          };
        } catch (err) {
          console.warn("Error processing vendor data:", err);
          return null;
        }
      }).filter(v => v !== null) as Array<{
      vendorId: number;
      vendorName: string;
      location: string;
      leadTime: number;
      unitCost: number;
      orderCount: number;
      lastOrderDate: string | null;
      isPrimary: boolean;
      fromItemVendor: boolean;
    }>;

    // Combine both sources
    let vendorData = [...vendorDataFromItemVendors, ...vendorDataFromPOs];

    // If item has a primary vendor (from item creation) and it's not already in the vendorData, add it
    if (item.vendorId && item.vendor) {
      const vendorAlreadyIncluded = vendorData.some(v => v.vendorId === item.vendor.id);
      if (!vendorAlreadyIncluded) {
        const location = item.vendor.address ? item.vendor.address.split(',')[0] : '';
        const leadTime = item.vendor.lead_time_days !== null && item.vendor.lead_time_days !== undefined
          ? item.vendor.lead_time_days
          : (item.lead_time_days || 0);
        const unitCost = item.perUnitPrice || item.default_unit_price || 0;
        
        vendorData.push({
          vendorId: item.vendor.id,
          vendorName: item.vendor.vendorName || 'Unknown Vendor',
          location: location,
          leadTime: leadTime,
          unitCost: Number(unitCost),
          orderCount: 0,
          lastOrderDate: null,
          isPrimary: true, // This is the primary vendor from item creation
          fromItemVendor: false,
        });
      }
    }

    // Determine primary vendor - prioritize ItemVendor isPrimary flag
    let primaryVendorId: number | null = null;
    
    // First, check if any ItemVendor is marked as primary
    const primaryItemVendor = vendorDataFromItemVendors.find(v => v.isPrimary);
    if (primaryItemVendor) {
      primaryVendorId = primaryItemVendor.vendorId;
    } else if (item.vendorId) {
      // If no ItemVendor primary, use item's explicit vendor
      primaryVendorId = item.vendorId;
    } else if (vendorData.length > 0) {
      // Calculate vendor scores (lower is better) for auto-selection
      const costs = vendorData.map(v => v.unitCost).filter(c => c > 0);
      const leadTimes = vendorData.map(v => v.leadTime).filter(lt => lt > 0);
      
      const minCost = costs.length > 0 ? Math.min(...costs) : 0;
      const maxCost = costs.length > 0 ? Math.max(...costs) : 0;
      const minLeadTime = leadTimes.length > 0 ? Math.min(...leadTimes) : 0;
      const maxLeadTime = leadTimes.length > 0 ? Math.max(...leadTimes) : 0;

      const costRange = maxCost - minCost || 1;
      const leadTimeRange = maxLeadTime - minLeadTime || 1;

      // Calculate scores: 60% weight on cost, 40% on lead time
      const scoredVendors = vendorData.map(v => {
        const normalizedCost = costs.length > 0 ? (v.unitCost - minCost) / costRange : 0.5;
        const normalizedLeadTime = leadTimes.length > 0 ? (v.leadTime - minLeadTime) / leadTimeRange : 0.5;
        const score = (normalizedCost * 0.6) + (normalizedLeadTime * 0.4);
        return { ...v, score };
      });

      // Sort by score (lower is better), then by order count (higher is better)
      scoredVendors.sort((a, b) => {
        if (Math.abs(a.score - b.score) < 0.01) {
          return b.orderCount - a.orderCount;
        }
        return a.score - b.score;
      });

      primaryVendorId = scoredVendors[0].vendorId;
    }

    // Build final vendors array with status
    vendors.push(...vendorData.map(v => ({
      vendorId: v.vendorId,
      vendorName: v.vendorName,
      location: v.location,
      status: (v.vendorId === primaryVendorId || v.isPrimary) ? "Primary" as const : "Secondary" as const,
      leadTime: v.leadTime,
      unitCost: v.unitCost,
      orderCount: v.orderCount,
      lastOrderDate: v.lastOrderDate,
    })));

    // Sort: Primary first (ItemVendor primary first), then by unit cost
    vendors.sort((a, b) => {
      const aIsPrimaryItemVendor = vendorDataFromItemVendors.find(v => v.vendorId === a.vendorId && v.isPrimary);
      const bIsPrimaryItemVendor = vendorDataFromItemVendors.find(v => v.vendorId === b.vendorId && v.isPrimary);
      
      if (aIsPrimaryItemVendor && !bIsPrimaryItemVendor) return -1;
      if (bIsPrimaryItemVendor && !aIsPrimaryItemVendor) return 1;
      if (a.status === "Primary" && b.status !== "Primary") return -1;
      if (b.status === "Primary" && a.status !== "Primary") return 1;
      return a.unitCost - b.unitCost;
    });

    // Get recommended vendor (primary vendor)
    const recommendedVendor = primaryVendorId && vendors.length > 0 
      ? vendors.find(v => v.vendorId === primaryVendorId) || vendors[0]
      : (vendors.length > 0 ? vendors[0] : null);

    // Fetch Purchase Order History
    let purchaseOrderHistory: Array<{
      purchaseOrderId: number;
      purchaseOrderNumber: string;
      vendorName: string;
      quantity: number;
      status: string;
      orderDate: string | null;
    }> = [];
    try {
      // First try to find by itemId
      let allPOItems = await poItemRepo.find({
        where: { itemId: item.id },
        relations: ["purchaseOrder", "purchaseOrder.vendor"],
        order: { createdAt: "DESC" },
        take: 50,
      });

      // If no results and item has itemId (item code), also try matching by itemNumber
      if (allPOItems.length === 0 && item.itemId) {
        const itemCodeMatch = item.itemId.replace(/^(ITEM-|IT#)/, ''); // Remove legacy prefixes if present
        const additionalPOItems = await poItemRepo
          .createQueryBuilder("poi")
          .leftJoinAndSelect("poi.purchaseOrder", "po")
          .leftJoinAndSelect("po.vendor", "vendor")
          .where("poi.itemId IS NULL OR poi.itemId = :itemId", { itemId: item.id })
          .andWhere("(poi.itemNumber LIKE :itemCode OR poi.itemNumber = :itemIdCode)", {
            itemCode: `%${itemCodeMatch}%`,
            itemIdCode: item.itemId
          })
          .orderBy("poi.createdAt", "DESC")
          .take(50)
          .getMany();
        
        if (additionalPOItems.length > 0) {
          allPOItems = additionalPOItems;
        }
      }

      purchaseOrderHistory = allPOItems.map(poi => {
        const orderDate = poi.purchaseOrder?.createdDate || poi.purchaseOrder?.createdAt || null;
        return {
          purchaseOrderId: poi.poId,
          purchaseOrderNumber: poi.purchaseOrder?.poNumber || `PO#${String(poi.poId).padStart(5, "0")}`,
          vendorName: poi.purchaseOrder?.vendor?.vendorName || "N/A",
          quantity: poi.orderQuantity || 0,
          status: poi.purchaseOrder?.status || "Unknown",
          orderDate: orderDate ? (orderDate instanceof Date ? orderDate.toISOString() : String(orderDate)) : null,
        };
      });

      console.log(`[PurchasePlanning] Found ${purchaseOrderHistory.length} purchase orders for item ${item.id} (${item.itemId})`);
    } catch (err: any) {
      console.error("[PurchasePlanning] Error fetching purchase order history:", err);
      console.error("[PurchasePlanning] Error details:", err?.message, err?.stack);
    }


    const shortage = Math.max(0, totalDemand - (available + incoming));
    const hasSufficientStock = shortage <= 0;
    const hasIncomingPO = (incomingBreakdown?.length || 0) > 0 && incoming > 0;
    const missingPO = !hasIncomingPO && toBuy > 0;

    res.json({
      ok: true,
      item: {
        id: item.id,
        itemId: item.itemId,
        itemName: item.itemName,
        itemImage: item.itemImage,
        itemType: item.item_type,
        unitOfMeasure: item.unit_of_measure || "Pieces",
        location: item.location,
        vendor: item.vendor ? {
          id: item.vendor.id,
          name: item.vendor.vendorName,
          speciality: item.vendor.speciality,
        } : null,
        leadTime: item.lead_time_days || null,
      },
      stock: {
        onHand,
        minimumStock,
        allocated,
        available,
      },
      demand: {
        directSO: directSODemand,
        productionJobs: productionJobDemand,
        minimumStock,
        total: totalDemand,
      },
      incoming: {
        total: incoming,
        breakdown: incomingBreakdown,
      },
      toBuy,
      sufficiency: {
        hasSufficientStock,
        shortage,
        suggestion: hasSufficientStock
          ? "Enough on-hand/incoming to cover current demand"
          : `Short by ${shortage} ${item.unit_of_measure || "Pieces"}`,
      },
      alerts: {
        missingPO,
      },
      unitCost: Number(unitCost.toFixed(2)),
      totalCost: Number((unitCost * toBuy).toFixed(2)),
      purchaseOrderRecommendation: toBuy > 0 ? {
        recommended: true,
        quantity: toBuy,
        vendor: recommendedVendor ? {
          id: recommendedVendor.vendorId,
          name: recommendedVendor.vendorName,
          speciality: item.vendor?.speciality || null,
        } : null,
        unitCost: Number(unitCost.toFixed(2)),
        estimatedTotalCost: Number((unitCost * toBuy).toFixed(2)),
        unitOfMeasure: item.unit_of_measure || "Pieces",
      } : null,
      vendors: vendors || [],
      graphData: {
        dates: dates || [],
        onHandProjection: onHandProjection || [],
        minimumStock: minimumStock || 0,
        incomingEvents: incomingBreakdown.map(po => ({
          date: po.expectedDate,
          quantity: po.quantity,
          type: "PO",
          poNumber: po.poNumber,
        })),
        demandEvents: [
          ...soDemandSources.map(so => ({
            date: so.dueDate,
            quantity: -so.quantity,
            type: "SO",
            sourceId: so.sourceId,
          })),
          ...jobDemandSources.map(job => ({
            date: job.dueDate || job.startDate,
            quantity: -job.quantity,
            type: "Job",
            sourceId: job.sourceId,
          })),
        ],
      },
      sourceTable,
      purchaseOrderHistory,
    });
  } catch (err: any) {
    console.error("Error fetching item purchase planning details:", err);
    console.error("Error stack:", err?.stack);
    res.status(500).json({ 
      ok: false, 
      message: "Error fetching item details",
      error: process.env.NODE_ENV === 'development' ? err?.message : undefined
    });
  }
};

/**
 * GET Item Purchase History
 * GET /api/purchasing/item/:itemId/history
 */
export const getItemPurchaseHistory = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.params.itemId);
    if (Number.isNaN(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const poRepo = AppDataSource.getRepository(PurchaseOrder);

    // Get all purchase order items for this item
    const poItems = await poItemRepo.find({
      where: { itemId },
      relations: ["purchaseOrder", "purchaseOrder.vendor"],
      order: { createdAt: "DESC" },
      take: 50,
    });

    const history = poItems.map(poi => ({
      id: poi.id,
      purchaseOrderId: poi.poId,
      purchaseOrderNumber: poi.purchaseOrder?.poNumber || "N/A",
      vendorName: poi.purchaseOrder?.vendor?.vendorName || "N/A",
      quantity: poi.orderQuantity,
      unitPrice: poi.unitPrice,
      subtotal: poi.subtotal,
      orderDate: poi.purchaseOrder?.createdDate || poi.createdAt,
      expectedReceiveDate: poi.expectedReceiveDate,
      status: poi.purchaseOrder?.status || "Unknown",
      receivingStatus: poi.purchaseOrder?.receivingStatus,
    }));

    res.json({
      ok: true,
      history,
      totalPurchases: history.length,
      totalQuantity: history.reduce((sum, h) => sum + h.quantity, 0),
      totalValue: history.reduce((sum, h) => sum + parseFloat(String(h.subtotal || 0)), 0),
    });
  } catch (err) {
    console.error("Error fetching item purchase history:", err);
    res.status(500).json({ ok: false, message: "Error fetching purchase history" });
  }
};

/**
 * GET Predictive Purchase Planning Insights & Batch Recommendations
 * GET /api/purchasing/predictive-insights
 */
export const getPredictiveBatchingInsights = async (req: Request, res: Response) => {
  try {
    const soItemRepo = AppDataSource.getRepository(SalesOrderItem);

    const activeSoItems = await soItemRepo.createQueryBuilder("soi")
      .leftJoinAndSelect("soi.item", "item")
      .leftJoinAndSelect("soi.salesOrder", "so")
      .where("so.status IN (:...statuses)", { statuses: ["Pending", "In Progress", "Draft", "pending", "in progress"] })
      .getMany();

    const demandByItem = new Map<number, { itemTitle: string; totalQty: number; orderCount: number; salesOrders: string[] }>();

    for (const soi of activeSoItems) {
      if (!soi.itemId) continue;
      const existing = demandByItem.get(soi.itemId) || {
        itemTitle: soi.itemTitle || "Catalog Item",
        totalQty: 0,
        orderCount: 0,
        salesOrders: [],
      };
      existing.totalQty += Number(soi.quantity || 0);
      existing.orderCount += 1;
      if (soi.salesOrder?.sales_order_number) {
        existing.salesOrders.push(soi.salesOrder.sales_order_number);
      }
      demandByItem.set(soi.itemId, existing);
    }

    const insights = [];
    for (const [itemId, data] of demandByItem.entries()) {
      if (data.orderCount >= 2) {
        const recommendedBatch = Math.ceil(data.totalQty * 1.5);
        insights.push({
          itemId,
          itemTitle: data.itemTitle,
          orderCount: data.orderCount,
          totalQtyDemand: data.totalQty,
          recommendedBatchQty: recommendedBatch,
          salesOrders: data.salesOrders,
          insightMessage: `Item '${data.itemTitle}' is requested across ${data.orderCount} active Sales Orders (${data.totalQty}u total). Recommended: Consolidate production into a batch of ${recommendedBatch}u for machine setup efficiency.`,
        });
      }
    }

    return res.json({ ok: true, insights, count: insights.length });
  } catch (err: any) {
    console.error("[PurchasePlanning] Error generating predictive insights:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to generate predictive insights" });
  }
};

/**
 * GET /api/purchasing/demand-aggregation
 * Job-centric demand rollup with netting + batching (Part 17).
 * Consumes getPurchasableMaterialRequirements from the Job module — no duplicate subcontract/free-issue rules.
 */
export const getDemandAggregation = async (req: Request, res: Response) => {
  try {
    const raw = req.query.batchWindowDays;
    const batchWindowDays =
      raw != null && String(raw).trim() !== "" ? Number(raw) : undefined;
    const result = await computeDemandAggregation({ batchWindowDays });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    console.error("[PurchasePlanning] demand aggregation error:", err);
    return res.status(500).json({
      ok: false,
      message: err?.message || "Failed to compute demand aggregation",
    });
  }
};

