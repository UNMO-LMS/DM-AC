import { EntityManager, In, IsNull } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { ItemInventory } from "../entity/ItemInventory";
import { ItemTransaction } from "../entity/ItemTransaction";
import { ItemTag } from "../entity/ItemTag";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { isRawMaterial } from "../utils/itemCategoryUtils";

/**
 * Inventory Service
 * Handles inventory updates and deductions transactionally
 */
export class InventoryService {
    static resolveJobQuantity(job: SalesOrderItemJob): number {
        const produced = Number(job.produced_qty ?? 0);
        const ordered = Number(job.ordered_qty ?? 0);
        const itemQty = Number(job.item?.quantity ?? 0);
        return produced > 0 ? produced : (itemQty > 0 ? itemQty : ordered);
    }

    static getAvailableQuantity(inv: ItemInventory): number {
        const onHand = Number(inv.quantityOnHand || 0);
        const reserved = Number(inv.quantityReserved || 0);
        return Math.max(0, onHand - reserved);
    }

    /** Marker written when finished goods are posted to the unreserved warehouse pool. */
    static readonly FINISHED_GOODS_POSTED_NOTE = "[Inventory] Posted";

    /**
     * Add finished goods to the default (null-location) warehouse pool without reserving them.
     */
    /**
     * Adds finished units to the item's general (unreserved) stock.
     * Pass `ledger` to also write an ItemTransaction row, so the post shows in the item's
     * transaction history (Inventory V2 ledger).
     */
    static async postFinishedGoodsToGeneralPool(
        manager: EntityManager,
        catalogItemId: number,
        qty: number,
        ledger?: { sourceType: string; sourceId: number | null; notes: string }
    ): Promise<void> {
        const postQty = Number(qty);
        if (!catalogItemId || !(postQty > 0)) return;

        let inventory = await manager.findOne(ItemInventory, {
            where: { itemId: catalogItemId, locationId: IsNull() },
            lock: { mode: "pessimistic_write" },
        });

        if (!inventory) {
            inventory = manager.getRepository(ItemInventory).create({
                itemId: catalogItemId,
                locationId: null,
                quantityOnHand: 0,
                quantityAvailable: 0,
                quantityReserved: 0,
                quantityIncoming: 0,
                quantityDemand: 0,
                lastTransactionDate: new Date(),
            });
        }

        inventory.quantityOnHand = (Number(inventory.quantityOnHand) || 0) + postQty;
        inventory.quantityAvailable = Math.max(
            0,
            Number(inventory.quantityOnHand || 0) - Number(inventory.quantityReserved || 0)
        );
        inventory.lastTransactionDate = new Date();
        await manager.save(inventory);

        if (ledger) {
            await manager.save(
                manager.create(ItemTransaction, {
                    itemId: catalogItemId,
                    transactionType: "made",
                    quantityChange: Math.round(postQty),
                    sourceType: ledger.sourceType,
                    sourceId: ledger.sourceId,
                    locationId: null,
                    transactionDate: new Date(),
                    notes: ledger.notes,
                    createdBy: null,
                })
            );
        }
    }

    /**
     * Safely deducts a tool replacement from warehouse stock and logs a transaction.
     */
    static async deductToolReplacement(
        manager: EntityManager,
        itemId: number,
        qtyToDeduct: number,
        jobId: number,
        userId: number,
        reason: string
    ): Promise<void> {
        const allocationResult = await this.autoAllocateFIFO(manager, jobId, itemId, qtyToDeduct);

        if (allocationResult.allocated < qtyToDeduct) {
            throw new Error(`Insufficient available inventory for item ${itemId}. Available: ${allocationResult.allocated}, Required: ${qtyToDeduct}`);
        }

        const { ItemTransaction } = require("../entity/ItemTransaction");
        const tx = manager.create(ItemTransaction, {
            itemId: itemId,
            transactionType: "used",
            quantityChange: -qtyToDeduct,
            sourceType: "JobToolReplacement",
            sourceId: jobId,
            locationId: null,
            transactionDate: new Date(),
            notes: reason,
            createdBy: userId
        });
        await manager.save(tx);

        console.log(`[InventoryService] Deducted ${qtyToDeduct} of item ${itemId} for tool replacement (Job ${jobId})`);
    }

    /**
     * Get detailed inventory breakdown (on-hand, reserved, available) for a catalog item
     */
    static async getAvailableStockDetails(itemId: number, manager?: EntityManager): Promise<{
        itemId: number;
        quantityOnHand: number;
        quantityReserved: number;
        quantityAvailable: number;
    }> {
        const em = manager || AppDataSource.manager;
        const inv = await em.findOne(ItemInventory, {
            where: { itemId, locationId: IsNull() }
        });

        const quantityOnHand = Number(inv?.quantityOnHand || 0);
        const quantityReserved = Number(inv?.quantityReserved || 0);
        const quantityAvailable = Math.max(0, quantityOnHand - quantityReserved);

        return {
            itemId,
            quantityOnHand,
            quantityReserved,
            quantityAvailable,
        };
    }

    /**
     * Deduct inventory for a completed Sales Order
     * @param manager Transactional Entity Manager
     * @param order Sales Order entity
     */
    static async deductForSalesOrder(manager: EntityManager, order: SalesOrder): Promise<void> {
        if (order.status !== "Completed") return;

        console.log(`[InventoryService] Deducting inventory for Sales Order ${order.id}`);

        for (const item of order.items) {
            if (!item.itemId) continue;

            // Lock the inventory row for update to prevent race conditions
            const inventory = await manager.findOne(ItemInventory, {
                where: { itemId: item.itemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
            });

            if (inventory) {
                const qtyToDeduct = Number(item.quantity || 0);
                const oldQty = Number(inventory.quantityOnHand || 0);
                const newQty = Math.max(0, oldQty - qtyToDeduct);

                inventory.quantityOnHand = newQty;

                // Update available quantity (assuming available = onHand - allocated)
                // Note: Simple logic for now, refine based on specific allocation rules if needed
                const oldAvailable = Number(inventory.quantityAvailable || 0);
                inventory.quantityAvailable = Math.max(0, oldAvailable - qtyToDeduct);

                inventory.lastTransactionDate = new Date();

                await manager.save(inventory);
                console.log(`[InventoryService] Deducted ${qtyToDeduct} of item ${item.itemId} (Remaining: ${newQty})`);
            } else {
                console.warn(`[InventoryService] No inventory record found for item ${item.itemId}`);
            }
        }
    }

    /**
     * Reserve finished goods when a Production job is completed.
     * - fromStock: true — pieces already on hand; only increases quantityReserved (not onHand). Deduction happens in shipReservedForJob when the SO is Shipped.
     * - fromStock: false — manufacturing/receipt path; increases onHand, then reserves; BOM materials deducted here.
     */
    static async reserveFinishedGoodsForJob(
        manager: EntityManager,
        job: SalesOrderItemJob,
        options?: { fromStock?: boolean; quantity?: number }
    ): Promise<void> {
        const {
            getFinishedGoodsReservedQtyFromNotes,
        } = require("./jobFinishedGoodsReservation") as typeof import("./jobFinishedGoodsReservation");

        const alreadyReserved = getFinishedGoodsReservedQtyFromNotes(job.job_notes);
        const targetQty =
            options?.quantity != null && Number(options.quantity) > 0
                ? Number(options.quantity)
                : this.resolveJobQuantity(job);
        const reserveQty = Math.max(0, targetQty - alreadyReserved);

        if (reserveQty <= 0) {
            console.log(
                `[InventoryService] Job ${job.id} already reserved ${alreadyReserved} of ${targetQty}. Skipping.`
            );
            return;
        }

        if (!job.item?.itemId) {
            console.warn(`[InventoryService] Job ${job.id} skipped: no catalog link (item.itemId is null). Item loaded: ${!!job.item}`);
            return;
        }

        const fromStock = options?.fromStock === true;
        if (fromStock) {
            const {
                isSubcontractedJob,
                isFreeIssueJob,
                isFreeIssueFinishedGoodsOnInventory,
                isVendorSubcontractFinishedGoodsReceived,
                ensureVendorSubcontractFinishedGoodsReceived,
            } = require("./jobMaterialAllocationPolicy");
            if (isSubcontractedJob(job)) {
                let vendorOk = isVendorSubcontractFinishedGoodsReceived(job);
                if (!vendorOk) {
                    vendorOk = await ensureVendorSubcontractFinishedGoodsReceived(manager, job);
                }
                if (!vendorOk) {
                    throw new Error(
                        "Cannot reserve warehouse finished goods for a Subcontracted job. Use vendor receipt or convert to standard manufacturing."
                    );
                }
            }
            if (isFreeIssueJob(job) && !isSubcontractedJob(job) && !isFreeIssueFinishedGoodsOnInventory(job)) {
                throw new Error(
                    "Cannot reserve warehouse finished goods for a Free Issue job until manufacturing is complete and finished goods are posted to inventory. Receive customer material from the Free Issue GRN and complete the job first."
                );
            }
        }

        let inventory = await manager.findOne(ItemInventory, {
            where: { itemId: job.item.itemId, locationId: IsNull() },
            lock: { mode: "pessimistic_write" }
        });

        if (!inventory) {
            const repo = manager.getRepository(ItemInventory);
            inventory = repo.create({
                itemId: job.item.itemId,
                locationId: null,
                quantityOnHand: 0,
                quantityAvailable: 0,
                quantityReserved: 0,
                quantityIncoming: 0,
                quantityDemand: 0
            });
        }

        if (fromStock) {
            let availableQty = this.getAvailableQuantity(inventory);
            // Receipt can set produced / inventory_posted_at without leaving free stock
            // (nothing posted, or on-hand already reserved). Add the missing free units
            // for this job without releasing anyone else's reservation.
            const {
                isSubcontractedJob: isSubJob,
                isVendorSubcontractFinishedGoodsReceived,
                ensureVendorSubcontractFinishedGoodsReceived,
            } = require("./jobMaterialAllocationPolicy");
            const onHand = Number(inventory.quantityOnHand || 0);
            const alreadyReservedOnHand = Number(inventory.quantityReserved || 0);
            let vendorReceived =
                isSubJob(job) && isVendorSubcontractFinishedGoodsReceived(job);
            if (isSubJob(job) && !vendorReceived) {
                vendorReceived = await ensureVendorSubcontractFinishedGoodsReceived(manager, job);
            }
            const canBackfillReceipt =
                (job.inventory_posted_at != null || vendorReceived) &&
                (!isSubJob(job) || vendorReceived);
            if (availableQty < reserveQty && canBackfillReceipt) {
                const freeQty = onHand - alreadyReservedOnHand;
                const shortfall = Math.max(0, reserveQty - freeQty);
                if (shortfall > 0) {
                    inventory.quantityOnHand = onHand + shortfall;
                    inventory.quantityAvailable = Math.max(
                        0,
                        Number(inventory.quantityOnHand || 0) - alreadyReservedOnHand
                    );
                    availableQty = this.getAvailableQuantity(inventory);
                    console.warn(
                        `[InventoryService] Job ${job.id}: backfilled ${shortfall} FG unit(s) before fromStock reserve.`
                    );
                }
            }
            if (availableQty < reserveQty) {
                throw new Error(`Insufficient available inventory to reserve. Available: ${availableQty}, Required: ${reserveQty}`);
            }
        } else {
            const oldOnHand = Number(inventory.quantityOnHand || 0);
            inventory.quantityOnHand = Math.max(0, oldOnHand + reserveQty);
        }

        const oldReserved = Number(inventory.quantityReserved || 0);
        inventory.quantityReserved = Math.max(0, oldReserved + reserveQty);
        inventory.quantityAvailable = Math.max(0, Number(inventory.quantityOnHand || 0) - inventory.quantityReserved);
        inventory.lastTransactionDate = new Date();

        await manager.save(inventory);

        job.inventory_reserved_at = new Date();
        await manager.save(job);

        if (!fromStock) {
            // Remove .js extension for ts-node compatibility
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { BOMExplosionService } = require("./bomExplosionService");

            try {
                const bomComponents = await BOMExplosionService.explodeBOMForItem(job.item.itemId, reserveQty);

                // Fetch tags for all components (Material vs Tools/Other - materials deducted here, tools via Tool Condition)
                const componentIds = bomComponents.map((c: any) => c.componentItemId);
                const tagRepo = AppDataSource.getRepository(ItemTag);
                const allTags = await tagRepo.find({
                    where: { itemId: In(componentIds) },
                    select: ["itemId", "tagName"],
                });
                const tagsByItemId = new Map<number, string[]>();
                for (const t of allTags) {
                    const arr = tagsByItemId.get(t.itemId) || [];
                    if (t.tagName) arr.push(t.tagName);
                    tagsByItemId.set(t.itemId, arr);
                }

                for (const component of bomComponents) {
                    // Deduct Raw Material (category) or legacy Material-tagged rows.
                    // Tooling / Consumables are handled via tool breakage / reusable flows.
                    const tagNames = tagsByItemId.get(component.componentItemId) || [];
                    const inventoryCategory = String(
                      component.componentItem?.inventory_category || ""
                    ).trim();
                    const isMaterialComponent =
                      inventoryCategory === "Raw Material" || isRawMaterial(tagNames);
                    if (!isMaterialComponent) {
                        console.log(`[InventoryService] Skipping deduction for component ${component.componentItemId} (Tools/Other - reusable)`);
                        continue;
                    }

                    const compInventory = await manager.findOne(ItemInventory, {
                        where: { itemId: component.componentItemId, locationId: IsNull() },
                        lock: { mode: "pessimistic_write" }
                    });

                    if (compInventory) {
                        const deductQty = component.totalDemand;
                        const oldOnHand = Number(compInventory.quantityOnHand || 0);
                        const oldAvailable = Number(compInventory.quantityAvailable || 0);

                        compInventory.quantityOnHand = Math.max(0, oldOnHand - deductQty);
                        compInventory.quantityAvailable = Math.max(0, oldAvailable - deductQty);
                        compInventory.lastTransactionDate = new Date();

                        await manager.save(compInventory);
                        console.log(`[InventoryService] Deducted ${deductQty} of Material component ${component.componentItemId}`);
                    } else {
                        console.warn(`[InventoryService] Warning: No inventory record found for component ${component.componentItemId}`);
                    }
                }
            } catch (err) {
                console.error("[InventoryService] Error deducting components:", err);
                throw err;
            }
        }
    }

    /**
     * Ship reserved finished goods for a job (supports partial shipments).
     * Requires prior reservation — never deducts unreserved / general-pool stock.
     */
    static async shipReservedForJob(
        manager: EntityManager,
        job: SalesOrderItemJob,
        quantityToShip?: number
    ): Promise<number> {
        if (!job.item?.itemId) {
            throw new Error(`Job #${job.id} has no catalog item link — cannot ship from warehouse.`);
        }

        const { finishedUnitsReadyForSalesOrderDispatch } = require("./jobFinishedGoodsReservation") as typeof import("./jobFinishedGoodsReservation");
        const readyForDispatch = finishedUnitsReadyForSalesOrderDispatch(job as any);
        const targetQty =
            readyForDispatch > 0 ? readyForDispatch : this.resolveJobQuantity(job);
        const alreadyShipped = Number(job.shipped_qty || 0);
        const remaining = Math.max(0, targetQty - alreadyShipped);
        if (remaining <= 0) {
            return 0;
        }

        let shipQty = quantityToShip != null ? Number(quantityToShip) : remaining;
        if (!Number.isFinite(shipQty) || shipQty <= 0) {
            return 0;
        }
        shipQty = Math.min(shipQty, remaining);

        if (job.inventory_reserved_at == null) {
            const soLabel =
                job.item?.salesOrder?.sales_order_number ||
                (job.item?.salesOrder as any)?.id ||
                "this sales order";
            throw new Error(
                `Job #${job.id} still awaiting warehouse reserve for ${soLabel}. Reserve finished goods before shipping.`
            );
        }

        const inventory = await manager.findOne(ItemInventory, {
            where: { itemId: job.item.itemId, locationId: IsNull() },
            lock: { mode: "pessimistic_write" },
        });

        if (!inventory) {
            throw new Error(`No inventory record found for item ${job.item.itemId}`);
        }

        const reserved = Number(inventory.quantityReserved || 0);
        const onHand = Number(inventory.quantityOnHand || 0);

        if (reserved < shipQty) {
            throw new Error(
                `Cannot ship Job #${job.id}: reserved ${reserved} but shipping ${shipQty}. Reserve stock before shipping.`
            );
        }
        if (onHand < shipQty) {
            throw new Error(`Cannot ship Job #${job.id}: on-hand ${onHand} but shipping ${shipQty}.`);
        }

        inventory.quantityReserved = Math.max(0, reserved - shipQty);
        inventory.quantityOnHand = Math.max(0, onHand - shipQty);
        inventory.quantityAvailable = Math.max(
            0,
            Number(inventory.quantityOnHand) - Number(inventory.quantityReserved)
        );
        inventory.lastTransactionDate = new Date();
        await manager.save(inventory);

        job.shipped_qty = alreadyShipped + shipQty;
        if (job.shipped_qty >= targetQty) {
            job.inventory_shipped_at = job.inventory_shipped_at || new Date();
        }
        await manager.save(job);
        return shipQty;
    }

    /**
     * Backwards-compatible wrapper for legacy completion flow
     */
    static async completeProductionJob(manager: EntityManager, job: SalesOrderItemJob): Promise<void> {
        await this.reserveFinishedGoodsForJob(manager, job, { fromStock: false });
    }

    /**
     * Receive Purchase Order: Add to Inventory + Update PO
     */
    static async receivePurchaseOrder(manager: EntityManager, poId: number): Promise<void> {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { PurchaseOrder } = require("../entity/PurchaseOrder");
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { PurchaseOrderItem } = require("../entity/PurchaseOrderItem");

        const poRepo = manager.getRepository(PurchaseOrder);
        const poItemRepo = manager.getRepository(PurchaseOrderItem);

        const po = await poRepo.findOne({ where: { id: poId } });
        if (!po) throw new Error("Purchase Order not found");

        const alreadyReceivedTotal = Number(po.receivedQuantityTotal || 0);

        const poItems = await poItemRepo.find({ where: { poId } });
        if (!poItems.length) return;

        // Get Item repository for fallback lookup
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { Item } = require("../entity/Item");
        const itemRepo = manager.getRepository(Item);

        let linkedJobCatalogItemId: number | null = null;
        if (po.salesOrderItemJobId) {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { SalesOrderItemJob } = require("../entity/SalesOrderItemJob");
            const linkedJob = await manager.getRepository(SalesOrderItemJob).findOne({
                where: { id: Number(po.salesOrderItemJobId) },
                relations: ["item"],
            });
            if (linkedJob?.item?.itemId) {
                linkedJobCatalogItemId = Number(linkedJob.item.itemId);
            }
        }

        const resolveCatalogItemId = async (poItem: typeof poItems[number]): Promise<number | null> => {
            let catalogItemId: number | null = poItem.itemId || null;
            if (!catalogItemId && poItem.itemNumber) {
                const catalogItem = await itemRepo.findOne({
                    where: { itemId: poItem.itemNumber },
                });
                if (catalogItem) {
                    catalogItemId = catalogItem.id;
                }
            }
            if (!catalogItemId && linkedJobCatalogItemId) {
                catalogItemId = linkedJobCatalogItemId;
            }
            return catalogItemId;
        };

        // Calculate total ordered for items that can post to inventory
        let totalOrdered = 0;
        for (const item of poItems) {
            const catalogItemId = await resolveCatalogItemId(item);
            if (catalogItemId) {
                totalOrdered += Number(item.orderQuantity || 0);
            }
        }

        // Idempotency guard: if we already posted these quantities, skip
        // Note: This logic assumes partial receiving isn't fully granular yet (all or nothing per call logic from original controller)
        // If totalOrdered > 0 and we matched it, we are done.
        // However, if items weren't linked before, totalOrdered might have been 0, so we should still process
        if (alreadyReceivedTotal >= totalOrdered && totalOrdered > 0) {
            console.log(`[InventoryService] PO ${poId} already fully received (${alreadyReceivedTotal} >= ${totalOrdered}). Skipping.`);
            return;
        }

        let receivedTotal = alreadyReceivedTotal;

        for (const poItem of poItems) {
            let catalogItemId = await resolveCatalogItemId(poItem);

            if (catalogItemId && !poItem.itemId) {
                poItem.itemId = catalogItemId;
                await manager.save(poItem);
                console.log(`[InventoryService] Linked PO item to catalog id ${catalogItemId}.`);
            }

            // Skip if still no catalog item found
            if (!catalogItemId) {
                console.warn(`[InventoryService] Skipping PO item "${poItem.itemNumber || poItem.itemDescription}" - no catalog itemId found. Link the item to catalog to update inventory.`);
                continue;
            }

            const qty = Number(poItem.orderQuantity || 0);
            receivedTotal += qty;

            console.log(`[InventoryService] Receiving ${qty} of item ${catalogItemId} (${poItem.itemNumber || poItem.itemDescription}) from PO ${poId}`);

            // Lock inventory
            let inventory = await manager.findOne(ItemInventory, {
                where: { itemId: catalogItemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
            });

            if (!inventory) {
                const repo = manager.getRepository(ItemInventory);
                inventory = repo.create({
                    itemId: catalogItemId,
                    locationId: null,
                    quantityOnHand: 0,
                    quantityAvailable: 0,
                    quantityReserved: 0,
                    quantityIncoming: 0,
                    quantityDemand: 0,
                    lastTransactionDate: new Date()
                });
            }

            inventory.quantityOnHand = (Number(inventory.quantityOnHand) || 0) + qty;
            inventory.quantityAvailable = (Number(inventory.quantityAvailable) || 0) + qty;

            // Reduce incoming if it was tracked
            if (inventory.quantityIncoming && inventory.quantityIncoming > 0) {
                inventory.quantityIncoming = Math.max(0, inventory.quantityIncoming - qty);
            }

            inventory.lastTransactionDate = new Date();

            await manager.save(inventory);
        }

        po.receivedQuantityTotal = receivedTotal;
        await poRepo.save(po);
        console.log(`[InventoryService] PO ${poId} received total updated to ${receivedTotal}`);
    }

    /**
     * Resolve catalog item id for a PO / GRN line (itemId, itemNumber, or description/name).
     */
    static async resolveCatalogItemIdForGrnLine(
        manager: EntityManager,
        poItem?: { itemId?: number | null; itemNumber?: string | null; itemDescription?: string | null } | null,
        grnItem?: { itemId?: number | null; itemLabel?: string | null; itemNumber?: string | null } | null
    ): Promise<number | null> {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { Item } = require("../entity/Item");
        const itemRepo = manager.getRepository(Item);

        const rawGrnId = grnItem?.itemId ?? (grnItem as any)?.item_id ?? null;
        if (rawGrnId != null && rawGrnId !== "" && Number.isFinite(Number(rawGrnId))) {
            return Number(rawGrnId);
        }

        if (poItem?.itemId) return poItem.itemId;

        if (poItem?.itemNumber) {
            const byCode = await itemRepo.findOne({ where: { itemId: poItem.itemNumber } });
            if (byCode) return byCode.id;
        }

        const labelCandidates = [
            (grnItem as any)?.itemLabel,
            grnItem?.itemLabel,
            poItem?.itemDescription,
        ]
            .map((v) => (v == null ? "" : String(v).trim()))
            .filter(Boolean);

        for (const label of labelCandidates) {
            const namePart = label.split(/\s+[—–-]\s+/)[0]?.trim() || label;
            if (!namePart || /^IT#?\d+$/i.test(namePart)) continue;
            const exact = await itemRepo.findOne({ where: { itemName: namePart } });
            if (exact) return exact.id;
        }

        return null;
    }

    /**
     * Receive Purchase Order from GRN: Add received quantities to inventory (supports partial receiving)
     * @param manager Entity Manager
     * @param poId Purchase Order ID
     * @param grn Saved GRN with items
     * @param previousAcceptedByPoItem Map of poItemId -> baseline accepted qty: on **create**, unused (delta = line accepted); on **update**, this GRN line's accepted qty before save
     * @param inventoryMode **create** = new GRN (handles per-GRN incremental qty when received ≤ prior total from other GRNs); **update** = edited GRN (delta = new − old on this GRN)
     */
    static async receivePurchaseOrderFromGrn(
        manager: EntityManager,
        poId: number,
        grn: { items?: Array<{ poItemId?: number | null; itemId?: number | null; receivedQty?: number; acceptedQty?: number; accepted_qty?: number; ordered_qty?: number; received_qty?: number; itemLabel?: string; itemNumber?: string }> },
        previousAcceptedByPoItem?: Map<number, number>,
        inventoryMode: "create" | "update" = "update"
    ): Promise<void> {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { PurchaseOrderItem } = require("../entity/PurchaseOrderItem");
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { Item } = require("../entity/Item");

        const poItemRepo = manager.getRepository(PurchaseOrderItem);
        const { PurchaseOrder } = require("../entity/PurchaseOrder");
        const po = await manager.getRepository(PurchaseOrder).findOne({ where: { id: poId } });
        const poIsBlank = Boolean(po?.customerId && !po?.vendorId);
        const items = grn.items || [];
        if (!items.length && !previousAcceptedByPoItem) return;
        const blankPoItemIds: number[] = [];

        const poItems = await poItemRepo.find({ where: { poId } });
        const poItemMap = new Map(poItems.map((p) => [p.id, p]));

        // Combine all relevant poItemId keys from both the new items and previous state
        const allPoItemIds = new Set<number>();
        if (previousAcceptedByPoItem) {
            for (const key of previousAcceptedByPoItem.keys()) allPoItemIds.add(key);
        }
        for (const it of items) {
            const rawPid = it.poItemId ?? (it as any).po_item_id;
            const pid = rawPid != null && rawPid !== "" && Number.isFinite(Number(rawPid)) ? Number(rawPid) : null;
            if (pid != null) allPoItemIds.add(pid);
        }

        for (const poItemId of allPoItemIds) {
            const grnItem = items.find(it => {
                const rawPid = it.poItemId ?? (it as any).po_item_id;
                return Number(rawPid) === poItemId;
            });

            const accepted = grnItem
                ? Number(
                      (grnItem as any).acceptedQty ??
                          (grnItem as any).accepted_qty ??
                          0
                  )
                : 0;
            const previous = previousAcceptedByPoItem?.get(poItemId) ?? 0;

            let delta: number;
            if (inventoryMode === "create") {
                delta = accepted;
            } else {
                delta = accepted - previous;
            }

            const poItem = poItemId != null ? poItemMap.get(poItemId) : undefined;

            // Backfill only when the batch was never posted AND never issued to a job.
            // remaining 0 after an allocation or a destroy must not be treated as a missed receipt.
            if (delta === 0 && accepted > 0 && grnItem && (grnItem as any).id) {
                const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
                const existingLine = await manager.findOne(GoodsReceiptItem, {
                    where: { id: (grnItem as any).id },
                }) as any;
                const issued = await InventoryService.issuedQtyForGrnLine(manager, Number((grnItem as any).id));
                if (existingLine && Number(existingLine.remainingQty ?? 0) === 0 && issued <= 0) {
                    delta = Number(
                        (grnItem as any).acceptedQty ??
                        (grnItem as any).accepted_qty ??
                        0
                    );
                }
            }

            if (delta === 0) continue;

            let catalogItemId = await this.resolveCatalogItemIdForGrnLine(manager, poItem, grnItem as any);

            if (!catalogItemId) {
                console.warn(`[InventoryService] GRN item skipped - no catalog itemId for poItem ${poItemId}`);
                continue;
            }

            // Persist catalog link back onto PO / GRN lines for future GRNs
            if (poItem && !poItem.itemId) {
                poItem.itemId = catalogItemId;
                await manager.save(poItem);
            }
            if (grnItem && !(grnItem as any).itemId && (grnItem as any).id) {
                const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
                const grnItemRecord = await manager.findOne(GoodsReceiptItem, {
                    where: { id: (grnItem as any).id },
                }) as any;
                if (grnItemRecord && !grnItemRecord.itemId) {
                    grnItemRecord.itemId = catalogItemId;
                    await manager.save(grnItemRecord);
                }
            }

            const lineOwnership = (grnItem as any)?.ownershipSource ?? (grnItem as any)?.ownership_source;
            const isBlankPoLine = poIsBlank || lineOwnership === "blank_po_replacement";
            if (isBlankPoLine) {
                blankPoItemIds.push(catalogItemId);
                const lineId = Number((grnItem as any)?.id || 0);
                if (lineId > 0 && inventoryMode === "create") {
                    const { ItemTransaction } = require("../entity/ItemTransaction");
                    const txRepo = manager.getRepository(ItemTransaction);
                    const marked = await txRepo.findOne({
                        where: { sourceId: lineId, sourceType: "BlankPoExcluded" },
                    });
                    if (!marked) {
                        await txRepo.save(txRepo.create({
                            itemId: catalogItemId,
                            transactionType: "adjusted",
                            quantityChange: 0,
                            sourceType: "BlankPoExcluded",
                            sourceId: lineId,
                            locationId: null,
                            transactionDate: new Date(),
                            notes: "Blank PO receipt kept on the customer job and excluded from warehouse inventory.",
                        }));
                    }
                }
                if (grnItem && (grnItem as any).id) {
                    const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
                    const grnItemRecord = await manager.findOne(GoodsReceiptItem, { where: { id: (grnItem as any).id } }) as any;
                    if (grnItemRecord) {
                        grnItemRecord.remainingQty = (Number(grnItemRecord.remainingQty) || 0) + delta;
                        await manager.save(grnItemRecord);
                        console.log(
                            `[InventoryService] Blank PO GRN line ${grnItemRecord.id} remaining ${delta > 0 ? "+" : ""}${delta} — warehouse on-hand unchanged`
                        );
                    }
                }
                continue;
            }

            console.log(`[InventoryService] ${delta > 0 ? "Receiving" : "Adjusting"} ${delta} of item ${catalogItemId} from PO ${poId} (GRN)`);

            let inventory = await manager.findOne(ItemInventory, {
                where: { itemId: catalogItemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
            });
            if (!inventory) {
                const invRepo = manager.getRepository(ItemInventory);
                inventory = invRepo.create({
                    itemId: catalogItemId,
                    locationId: null,
                    quantityOnHand: 0,
                    quantityAvailable: 0,
                    quantityReserved: 0,
                    quantityIncoming: 0,
                    quantityDemand: 0,
                    lastTransactionDate: new Date()
                });
            }
            inventory.quantityOnHand = (Number(inventory.quantityOnHand) || 0) + delta;
            inventory.quantityAvailable = (Number(inventory.quantityAvailable) || 0) + delta;

            // For receiving (positive delta), reduce incoming. For correction (negative), do we add back to incoming?
            // Usually corrections of received qty don't re-open 'incoming' demand unless the PO is reopened.
            if (delta > 0 && inventory.quantityIncoming && inventory.quantityIncoming > 0) {
                inventory.quantityIncoming = Math.max(0, inventory.quantityIncoming - delta);
            }

            inventory.lastTransactionDate = new Date();
            await manager.save(inventory);

            // Ledger row so Inventory V2 shows where the stock came from.
            await manager.save(ItemTransaction, manager.create(ItemTransaction, {
                itemId: catalogItemId,
                transactionType: delta > 0 ? "received" : "adjusted",
                quantityChange: delta,
                sourceType: "GoodsReceipt",
                sourceId: Number((grnItem as any)?.id || 0) || null,
                locationId: null,
                transactionDate: new Date(),
                notes: delta > 0
                    ? `Received ${delta} from PO #${poId} (GRN)`
                    : `GRN correction ${delta} on PO #${poId}`,
            } as any));

            // Update specific batch tracking if item exists
            if (grnItem && (grnItem as any).id) {
                const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
                const grnItemRecord = await manager.findOne(GoodsReceiptItem, { where: { id: (grnItem as any).id } }) as any;
                if (grnItemRecord) {
                    grnItemRecord.remainingQty = (Number(grnItemRecord.remainingQty) || 0) + delta;
                    await manager.save(grnItemRecord);
                    console.log(`[InventoryService] Updated GRN Item batch ${grnItemRecord.id} with ${delta > 0 ? "+" : ""}${delta} remaining`);
                }
            }
        }

        if (blankPoItemIds.length > 0) {
            await InventoryService.detachBlankPoReceiptsFromWarehouse(manager, blankPoItemIds);
        }
    }

    /**
     * Blank PO receipts used to be added to warehouse on-hand. Reverse that once per GRN line.
     * Lines marked BlankPoExcluded were never posted and are left alone.
     */
    static async detachBlankPoReceiptsFromWarehouse(
        manager: EntityManager,
        itemIds?: number[]
    ): Promise<void> {
        const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
        const { ItemTransaction } = require("../entity/ItemTransaction");

        const qb = manager.getRepository(GoodsReceiptItem)
            .createQueryBuilder("gri")
            .innerJoinAndSelect("gri.goodsReceipt", "gr")
            .leftJoinAndSelect("gr.purchaseOrder", "po")
            .where("(gri.ownershipSource = :blank OR (po.customerId IS NOT NULL AND po.vendorId IS NULL))", {
                blank: "blank_po_replacement",
            });
        if (itemIds && itemIds.length > 0) {
            qb.andWhere("gri.itemId IN (:...itemIds)", { itemIds });
        }
        const lines = await qb.getMany();
        if (!lines.length) return;

        const ids = lines.map((line: { id: number }) => line.id);
        const marked = await manager.getRepository(ItemTransaction)
            .createQueryBuilder("t")
            .where("t.sourceId IN (:...ids)", { ids })
            .andWhere("t.sourceType IN (:...types)", { types: ["BlankPoExcluded", "BlankPoInventoryReversal"] })
            .getMany();
        const markedIds = new Set(marked.map((row: { sourceId?: number | null }) => Number(row.sourceId)));

        const pending = lines.filter((line: { id: number; itemId?: number | null; acceptedQty?: number | null; receivedQty?: number | null }) =>
            Boolean(line.itemId) && !markedIds.has(line.id)
        );
        const byItem = new Map<number, typeof pending>();
        for (const line of pending) {
            const itemId = Number(line.itemId);
            const group = byItem.get(itemId) || [];
            group.push(line);
            byItem.set(itemId, group);
        }

        const txRepo = manager.getRepository(ItemTransaction);
        for (const [itemId, itemLines] of byItem) {
            const inventory = await manager.findOne(ItemInventory, {
                where: { itemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" },
            });
            let onHand = Number(inventory?.quantityOnHand || 0);
            for (const line of itemLines) {
                const posted = Math.max(0, Number(line.acceptedQty || line.receivedQty || 0));
                const remove = Math.min(onHand, posted);
                onHand -= remove;
                await txRepo.save(txRepo.create({
                    itemId,
                    transactionType: "adjusted",
                    quantityChange: -remove,
                    sourceType: "BlankPoInventoryReversal",
                    sourceId: line.id,
                    locationId: null,
                    transactionDate: new Date(),
                    notes: `Blank PO GRN line ${line.id} removed from warehouse inventory (${posted} received).`,
                }));
            }
            if (inventory) {
                inventory.quantityOnHand = onHand;
                inventory.quantityAvailable = Math.max(0, onHand - Number(inventory.quantityReserved || 0));
                inventory.lastTransactionDate = new Date();
                await manager.save(inventory);
            }
        }
    }

    /**
     * Heal GRN batch remaining_qty when inventory was posted but the batch field was left at 0
     * (e.g. catalog link resolved after receive). Never posts on-hand here — that belongs to
     * receivePurchaseOrderFromGrn / its backfill, otherwise we double-count stock.
     */
    static async repairMissedGrnInventoryForPo(manager: EntityManager, poId: number): Promise<void> {
        const { GoodsReceipt } = require("../entity/GoodsReceipt");
        const { PurchaseOrderItem } = require("../entity/PurchaseOrderItem");

        const { PurchaseOrder } = require("../entity/PurchaseOrder");
        const po = await manager.getRepository(PurchaseOrder).findOne({ where: { id: poId } });
        const poIsBlank = Boolean(po?.customerId && !po?.vendorId);

        const grns = await manager.getRepository(GoodsReceipt).find({
            where: { poId },
            relations: ["items"],
        });
        if (!grns.length) return;

        const poItems = await manager.getRepository(PurchaseOrderItem).find({ where: { poId } });
        const poItemMap = new Map(poItems.map((p: any) => [p.id, p]));

        for (const grn of grns) {
            for (const line of grn.items || []) {
                if (poIsBlank || line.ownershipSource === "blank_po_replacement") continue;
                const received = Number(line.receivedQty ?? 0);
                const remaining = Number(line.remainingQty ?? 0);
                if (received <= 0) continue;

                const poItem = line.poItemId ? poItemMap.get(line.poItemId) : undefined;
                const catalogItemId = await this.resolveCatalogItemIdForGrnLine(manager, poItem, line as any);
                if (!catalogItemId) continue;

                if (poItem && !poItem.itemId) {
                    poItem.itemId = catalogItemId;
                    await manager.save(poItem);
                }
                if (!line.itemId) {
                    line.itemId = catalogItemId;
                    await manager.save(line);
                }

                const issued = await InventoryService.issuedQtyForGrnLine(manager, Number(line.id));
                if (issued > 0) {
                    // Already issued to a job or destroyed. Do not put the received qty back.
                    continue;
                }

                if (remaining > 0) continue;

                const qty = Number(line.acceptedQty ?? line.receivedQty ?? 0);
                if (qty <= 0) continue;

                // Never posted and never issued — restore batch remaining only.
                line.remainingQty = qty;
                await manager.save(line);
                console.log(
                    `[InventoryService] Healed GRN batch remaining_qty=${qty} for catalog item ${catalogItemId} (PO ${poId}, GRN line ${line.id}) — no on-hand change`
                );
            }
        }
    }

    /** Qty of this GRN line sitting on jobs or already destroyed. */
    static async issuedQtyForGrnLine(manager: EntityManager, grnItemId: number): Promise<number> {
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
        const rows = await manager.find(JobMaterialAllocation, { where: { grnItemId } }) as any[];
        return rows.reduce(
            (sum, row) => sum + Number(row.quantityAllocated || 0) + Number(row.quantityDestroyed || 0),
            0
        );
    }

    /**
     * Allocate material from a specific GRN batch
     */
    static async allocateFromBatch(
        manager: EntityManager,
        jobId: number,
        itemId: number,
        grnItemId: number,
        qty: number,
        skipCreateAllocation: boolean = false
    ): Promise<void> {
        const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");

        const grnItem = await manager.findOne(GoodsReceiptItem, {
            where: { id: grnItemId },
            relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
            lock: { mode: "pessimistic_write" }
        }) as any;

        if (!grnItem) throw new Error("GRN Item not found");
        const batchBefore = Number(grnItem.remainingQty);
        if (batchBefore < qty) {
            throw new Error(`Insufficient stock in batch. Available: ${grnItem.remainingQty}, Required: ${qty}`);
        }

        // Deduct from batch
        grnItem.remainingQty = batchBefore - qty;
        await manager.save(grnItem);

        const customerOwned = grnItem.ownershipSource === "customer_free_issue" ||
            grnItem.ownershipSource === "blank_po_replacement" ||
            String(grnItem.goodsReceipt?.grnNumber || "").startsWith("GRN-FREE-") ||
            Boolean(grnItem.goodsReceipt?.purchaseOrder?.customerId && !grnItem.goodsReceipt?.purchaseOrder?.vendorId);

        let invOnHandBefore: number | null = null;
        let invOnHandAfter: number | null = null;
        // Customer-owned material remains in the combined inventory total while
        // its ownership is tracked by the GRN batch and job allocation.
        if (!customerOwned) {
            const inventory = await manager.findOne(ItemInventory, {
                where: { itemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
            } as any) as any;
            if (inventory) {
                invOnHandBefore = Number(inventory.quantityOnHand);
                inventory.quantityOnHand = Math.max(0, Number(inventory.quantityOnHand) - qty);
                inventory.quantityAvailable = Math.max(0, Number(inventory.quantityAvailable) - qty);
                invOnHandAfter = Number(inventory.quantityOnHand);
                inventory.lastTransactionDate = new Date();
                await manager.save(inventory);
            } else {
                console.warn(
                    `[InventoryService.allocateFromBatch] Job ${jobId} item ${itemId} grnItem ${grnItemId}: no ItemInventory row — batch deducted only`
                );
            }
        }

        console.log(
            `[InventoryService.allocateFromBatch] job=${jobId} item=${itemId} grnItem=${grnItemId} qty=${qty} ` +
            `batchRemaining ${batchBefore}→${grnItem.remainingQty} customerOwned=${customerOwned}` +
            (invOnHandBefore != null ? ` warehouseOnHand ${invOnHandBefore}→${invOnHandAfter}` : "")
        );

        // Record allocation only if not skipped (merge rows for same job + batch)
        if (!skipCreateAllocation) {
            const existing = await manager.findOne(JobMaterialAllocation, {
                where: { jobId, itemId, grnItemId },
            }) as any;
            if (existing) {
                existing.quantityAllocated = Number(existing.quantityAllocated || 0) + qty;
                if (!existing.originalQuantityAllocated) {
                    existing.originalQuantityAllocated = existing.quantityAllocated;
                }
                await manager.save(existing);
            } else {
                const allocation = manager.create(JobMaterialAllocation, {
                    jobId,
                    itemId,
                    grnItemId,
                    quantityAllocated: qty,
                    originalQuantityAllocated: qty,
                });
                await manager.save(allocation);
            }
        }

    }

    /**
     * Allocate from warehouse on-hand that has no GRN batch
     * (opening stock / inventory adjustments without a goods receipt).
     */
    static async allocateFromUnbatchedStock(
        manager: EntityManager,
        jobId: number,
        itemId: number,
        qty: number,
        skipCreateAllocation: boolean = false,
        inventoryJobId?: number
    ): Promise<void> {
        if (qty <= 0) return;

        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");

        const whereCondition: any = { itemId, locationId: IsNull() };
        if (inventoryJobId) {
            whereCondition.jobId = inventoryJobId;
        }

        let inventory = await manager.findOne(ItemInventory, {
            where: whereCondition,
            lock: { mode: "pessimistic_write" }
        } as any) as any;

        if (!inventory) {
            throw new Error(`No warehouse inventory record for item ${itemId}`);
        }

        const available = Number(inventory.quantityAvailable ?? inventory.quantityOnHand ?? 0);
        if (available + 1e-9 < qty) {
            throw new Error(
                `Insufficient on-hand stock (no GRN). Available: ${available}, Required: ${qty}`
            );
        }

        const onHandBefore = Number(inventory.quantityOnHand);
        inventory.quantityOnHand = Math.max(0, Number(inventory.quantityOnHand) - qty);
        inventory.quantityAvailable = Math.max(0, Number(inventory.quantityAvailable) - qty);
        inventory.lastTransactionDate = new Date();
        await manager.save(inventory);
        console.log(
            `[InventoryService.allocateFromUnbatchedStock] job=${jobId} item=${itemId} qty=${qty} ` +
            `warehouseOnHand ${onHandBefore}→${inventory.quantityOnHand}`
        );

        if (!skipCreateAllocation) {
            const existing = await manager.findOne(JobMaterialAllocation, {
                where: { jobId, itemId, grnItemId: IsNull() }
            }) as any;
            if (existing) {
                existing.quantityAllocated = Number(existing.quantityAllocated) + qty;
                await manager.save(existing);
            } else {
                const allocation = manager.create(JobMaterialAllocation, {
                    jobId,
                    itemId,
                    grnItemId: null,
                    quantityAllocated: qty,
                });
                await manager.save(allocation);
            }
        }

    }

    /**
     * On-hand qty that is not covered by any GRN remainingQty (opening stock, etc.).
     */
    static async getUnbatchedOnHandQty(manager: EntityManager, itemId: number, jobId?: number): Promise<number> {
        const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
        const { MoreThan } = require("typeorm");

        const whereCondition: any = { itemId, locationId: IsNull() };
        if (jobId) {
            whereCondition.jobId = jobId;
        }

        const inventoryList = await manager.find(ItemInventory, {
            where: whereCondition,
        } as any) as any[];

        let available = 0;
        for (const inventory of inventoryList) {
            available += Number(inventory?.quantityAvailable ?? inventory?.quantityOnHand ?? 0);
        }

        if (available <= 0) return 0;

        const batchWhere: any = { itemId, remainingQty: MoreThan(0) };
        if (jobId) {
            // Need to join GoodsReceipt to check jobId
            const batches = await manager.createQueryBuilder(GoodsReceiptItem, "grnItem")
                .innerJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
                .where("grnItem.itemId = :itemId", { itemId })
                .andWhere("grnItem.remainingQty > 0")
                .andWhere("goodsReceipt.jobId = :jobId", { jobId })
                .getMany();
            const grnTotal = batches.reduce((s: number, b: any) => s + Number(b.remainingQty || 0), 0);
            return Math.max(0, Math.round((available - grnTotal) * 10000) / 10000);
        } else {
            const batches = await manager.find(GoodsReceiptItem, {
                where: batchWhere,
                select: ["id", "remainingQty"],
            } as any) as any[];
            const grnTotal = batches.reduce((s: number, b: any) => s + Number(b.remainingQty || 0), 0);
            // Customer free-issue pieces stay in on-hand after allocation while their
            // GRN remainingQty drops — subtract them so they never surface as general warehouse stock.
            const customerOwnedAllocated = await InventoryService.getCustomerOwnedAllocatedQty(manager, itemId);
            return Math.max(0, Math.round((available - grnTotal - customerOwnedAllocated) * 10000) / 10000);
        }
    }

    /** Qty currently allocated to jobs from customer free-issue GRN lines (still counted in on-hand). */
    static async getCustomerOwnedAllocatedQty(manager: EntityManager, itemId: number): Promise<number> {
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
        const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
        const { PurchaseOrder } = require("../entity/PurchaseOrder");
        const row = await manager
            .createQueryBuilder(JobMaterialAllocation, "allocation")
            .innerJoin(GoodsReceiptItem, "gri", "gri.id = allocation.grn_item_id")
            .innerJoin("gri.goodsReceipt", "gr")
            .leftJoin(PurchaseOrder, "po", "po.id = gr.po_id")
            .select("COALESCE(SUM(allocation.quantity_allocated), 0)", "qty")
            .where("allocation.item_id = :itemId", { itemId })
            .andWhere("allocation.quantity_allocated > 0")
            // Same rule as the item Pieces Breakdown. Blank-PO receipts are excluded: they are
            // already detached from on-hand (detachBlankPoReceiptsFromWarehouse).
            .andWhere(`(
                gri.ownership_source = 'customer_free_issue'
                OR (
                    gr.grn_number LIKE 'GRN-FREE-%'
                    AND COALESCE(gri.ownership_source, '') != 'blank_po_replacement'
                    AND (po.id IS NULL OR po.vendor_id IS NOT NULL OR po.customer_id IS NULL)
                )
            )`)
            .getRawOne();
        return Math.max(0, Number(row?.qty || 0));
    }

    /**
     * Automatically allocate from oldest batches (FIFO), then warehouse on-hand without GRN.
     */
    static async autoAllocateFIFO(
        manager: EntityManager,
        jobId: number,
        itemId: number,
        requiredQty: number
    ): Promise<{ allocated: number; unbatchedAllocated: number }> {
        const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
        const { MoreThan } = require("typeorm");

        const { SalesOrderItemJob } = require("../entity/SalesOrderItemJob");
        const job = await manager.findOne(SalesOrderItemJob, { where: { id: jobId }, relations: ["item"] }) as any;

        let availableBatches;
        if (job && job.item && job.item.free_issue) {
            availableBatches = await manager
                .createQueryBuilder(GoodsReceiptItem, "grnItem")
                .innerJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
                .where("grnItem.itemId = :itemId", { itemId })
                .andWhere("grnItem.remainingQty > 0")
                .andWhere("goodsReceipt.jobId = :jobId", { jobId })
                .orderBy("grnItem.createdAt", "ASC")
                .setLock("pessimistic_write")
                .getMany();
        } else {
            // Shared warehouse GRNs (jobId null) + GRNs received for this job (partial PO, etc.).
            // Matches getAllocationOptions so FIFO preview and allocate agree.
            availableBatches = await manager
                .createQueryBuilder(GoodsReceiptItem, "grnItem")
                .innerJoinAndSelect("grnItem.goodsReceipt", "goodsReceipt")
                .where("grnItem.itemId = :itemId", { itemId })
                .andWhere("grnItem.remainingQty > 0")
                .andWhere("(goodsReceipt.grnNumber IS NULL OR goodsReceipt.grnNumber NOT LIKE 'GRN-FREE-%')")
                .andWhere("(goodsReceipt.jobId IS NULL OR goodsReceipt.jobId = :jobId)", { jobId })
                .orderBy("grnItem.createdAt", "ASC")
                .setLock("pessimistic_write")
                .getMany();
        }

        let totalAllocated = 0;
        let unbatchedAllocated = 0;
        let remainingToAllocate = requiredQty;
        for (const batch of availableBatches) {
            if (remainingToAllocate <= 0) break;

            const take = Math.min(Number(batch.remainingQty), remainingToAllocate);
            await this.allocateFromBatch(manager, jobId, itemId, batch.id, take);
            remainingToAllocate -= take;
            totalAllocated += take;
        }

        if (remainingToAllocate > 0) {
            const { warehouseOnHandAllowedForJob, assertWarehouseMaterialAllocationAllowed } =
                require("./jobMaterialAllocationPolicy");
            let allowOnHand = job ? warehouseOnHandAllowedForJob(job, itemId) : true;
            if (allowOnHand && job) {
                try {
                    assertWarehouseMaterialAllocationAllowed(job, {
                        unbatchedOnHand: true,
                        catalogItemId: itemId,
                    });
                } catch {
                    allowOnHand = false;
                }
            }
            if (allowOnHand) {
                const unbatched = await this.getUnbatchedOnHandQty(manager, itemId, job?.item?.free_issue ? jobId : undefined);
                const take = Math.min(unbatched, remainingToAllocate);
                if (take > 0) {
                    await this.allocateFromUnbatchedStock(manager, jobId, itemId, take, false, job?.item?.free_issue ? jobId : undefined);
                    remainingToAllocate -= take;
                    totalAllocated += take;
                    unbatchedAllocated += take;
                }
            }
        }

        if (remainingToAllocate > 0) {
            console.warn(`[InventoryService] Auto-allocation for Job ${jobId} Item ${itemId} left ${remainingToAllocate} unallocated`);
        }

        return { allocated: totalAllocated, unbatchedAllocated };
    }

    /**
     * Deallocate (restore) material to a specific GRN batch (or on-hand if no GRN).
     */
    static async deallocateFromBatch(
        manager: EntityManager,
        jobId: number,
        allocationId: number
    ): Promise<void> {
        const { GoodsReceiptItem } = require("../entity/GoodsReceiptItem");
        const { JobMaterialAllocation } = require("../entity/JobMaterialAllocation");
        const { ItemInventory } = require("../entity/ItemInventory");

        const allocation = await manager.findOne(JobMaterialAllocation, {
            where: { id: allocationId },
            relations: ["grnItem", "grnItem.goodsReceipt", "grnItem.goodsReceipt.purchaseOrder"],
        }) as any;
        if (!allocation) return;

        const qty = Number(allocation.quantityAllocated);
        if (qty <= 0) {
            console.log(
                `[InventoryService.deallocateFromBatch] job=${jobId} alloc=${allocationId}: skip (usable qty 0)`
            );
            return;
        }

        let batchBefore: number | null = null;
        let batchAfter: number | null = null;
        // Restore batch stock when this allocation came from a GRN
        if (allocation.grnItemId != null) {
            const grnItem = await manager.findOne(GoodsReceiptItem, {
                where: { id: allocation.grnItemId },
                relations: ["goodsReceipt", "goodsReceipt.purchaseOrder"],
                lock: { mode: "pessimistic_write" }
            }) as any;
            if (grnItem) {
                batchBefore = Number(grnItem.remainingQty);
                const accepted = Number(
                    grnItem.acceptedQty || grnItem.receivedQty || grnItem.quantityReceived || 0
                );
                const restored = batchBefore + qty;
                grnItem.remainingQty =
                    accepted > 0 ? Math.min(accepted, restored) : restored;
                batchAfter = Number(grnItem.remainingQty);
                await manager.save(grnItem);
            }
        }

        // Restore global stock
        const customerOwned = allocation.grnItem?.ownershipSource === "customer_free_issue" ||
            allocation.grnItem?.ownershipSource === "blank_po_replacement" ||
            String(allocation.grnItem?.goodsReceipt?.grnNumber || "").startsWith("GRN-FREE-") ||
            Boolean(allocation.grnItem?.goodsReceipt?.purchaseOrder?.customerId && !allocation.grnItem?.goodsReceipt?.purchaseOrder?.vendorId);
        let invOnHandBefore: number | null = null;
        let invOnHandAfter: number | null = null;
        if (!customerOwned) {
            const inventory = await manager.findOne(ItemInventory, {
                where: { itemId: allocation.itemId, locationId: IsNull() },
                lock: { mode: "pessimistic_write" }
            } as any) as any;
            if (inventory) {
                invOnHandBefore = Number(inventory.quantityOnHand);
                inventory.quantityOnHand = (Number(inventory.quantityOnHand) || 0) + qty;
                inventory.quantityAvailable = (Number(inventory.quantityAvailable) || 0) + qty;
                invOnHandAfter = Number(inventory.quantityOnHand);
                inventory.lastTransactionDate = new Date();
                await manager.save(inventory);
            }
        }

        // Return usable qty to stock. Keep a zero-usable history row when destroy qty exists
        // so halt/replacement math still sees quantityDestroyed after Assign Material re-saves.
        const destroyedQty = Number(allocation.quantityDestroyed || 0);
        if (destroyedQty > 0) {
            allocation.quantityAllocated = 0;
            if (!Number(allocation.originalQuantityAllocated)) {
                allocation.originalQuantityAllocated = qty + destroyedQty;
            }
            await manager.save(JobMaterialAllocation, allocation);
            console.log(
                `[InventoryService.deallocateFromBatch] job=${jobId} alloc=${allocationId} item=${allocation.itemId} qty=${qty} ` +
                `grnItem=${allocation.grnItemId ?? "on-hand"} customerOwned=${customerOwned} ` +
                `kept destroy history=${destroyedQty}` +
                (batchBefore != null ? ` batchRemaining ${batchBefore}→${batchAfter}` : "") +
                (invOnHandBefore != null ? ` warehouseOnHand ${invOnHandBefore}→${invOnHandAfter}` : "")
            );
        } else {
            await manager.remove(JobMaterialAllocation, allocation);
            console.log(
                `[InventoryService.deallocateFromBatch] job=${jobId} alloc=${allocationId} item=${allocation.itemId} qty=${qty} ` +
                `grnItem=${allocation.grnItemId ?? "on-hand"} customerOwned=${customerOwned}` +
                (batchBefore != null ? ` batchRemaining ${batchBefore}→${batchAfter}` : "") +
                (invOnHandBefore != null ? ` warehouseOnHand ${invOnHandBefore}→${invOnHandAfter}` : "")
            );
        }
    }
}
