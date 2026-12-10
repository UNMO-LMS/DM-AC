import { describe, expect, it, jest } from "@jest/globals";
import { InventoryService } from "../services/InventoryService";
import { ItemInventory } from "../entity/ItemInventory";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { ItemTransaction } from "../entity/ItemTransaction";

function makeReceiveGrnManager(opts: {
  poId: number;
  poItemId: number;
  catalogItemId: number;
  initialOnHand?: number;
}) {
  const { poId, poItemId, catalogItemId, initialOnHand = 0 } = opts;
  const inventory: ItemInventory = {
    itemId: catalogItemId,
    locationId: null,
    quantityOnHand: initialOnHand,
    quantityAvailable: initialOnHand,
    quantityReserved: 0,
    quantityIncoming: 0,
    quantityDemand: 0,
    lastTransactionDate: new Date(),
  } as ItemInventory;

  const grnItemRecords = new Map<number, { id: number; remainingQty: number; itemId: number }>();
  let nextGrnLineId = 1000;

  const po = { id: poId, customerId: null, vendorId: 1 };
  const poItem = { id: poItemId, poId, itemId: catalogItemId, itemNumber: null, itemDescription: "Test" };

  const manager = {
    findOne: jest.fn(async (entity: unknown, opts?: any) => {
      if (entity === PurchaseOrder && opts?.where?.id === poId) return po;
      if (entity === ItemInventory && opts?.where?.itemId === catalogItemId) return inventory;
      if (entity === GoodsReceiptItem && opts?.where?.id) {
        return grnItemRecords.get(opts.where.id) ?? null;
      }
      return null;
    }),
    getRepository: jest.fn((entity: unknown) => {
      if (entity === PurchaseOrderItem) {
        return { find: jest.fn(async () => [poItem]) };
      }
      if (entity === PurchaseOrder) {
        return { findOne: jest.fn(async () => po) };
      }
      if (entity === ItemInventory) {
        return {
          create: jest.fn((row: Partial<ItemInventory>) => ({ ...inventory, ...row })),
        };
      }
      if (entity === ItemTransaction) {
        return { findOne: jest.fn(async () => null) };
      }
      if (entity === GoodsReceiptItem) {
        return { findOne: jest.fn(async (opts: any) => grnItemRecords.get(opts?.where?.id) ?? null) };
      }
      return { find: jest.fn(async () => []), findOne: jest.fn(async () => null) };
    }),
    save: jest.fn(async (entity: unknown, value?: unknown) => {
      const row = (value ?? entity) as ItemInventory & { remainingQty?: number };
      if (row && "quantityOnHand" in row) {
        inventory.quantityOnHand = row.quantityOnHand;
        inventory.quantityAvailable = row.quantityAvailable;
      }
      if (row && "remainingQty" in row && row.id) {
        grnItemRecords.set(row.id, row as any);
      }
      return row;
    }),
    create: jest.fn((_entity: unknown, value: unknown) => value),
  } as any;

  const registerGrnLine = (acceptedQty: number) => {
    const id = nextGrnLineId++;
    grnItemRecords.set(id, { id, remainingQty: 0, itemId: catalogItemId });
    return {
      id,
      poItemId,
      itemId: catalogItemId,
      acceptedQty,
      receivedQty: acceptedQty,
    };
  };

  return { manager, inventory, registerGrnLine, poId };
}

describe("InventoryService.receivePurchaseOrderFromGrn (accepted qty)", () => {
  it("create posts accepted qty only", async () => {
    const { manager, inventory, registerGrnLine, poId } = makeReceiveGrnManager({
      poId: 97,
      poItemId: 501,
      catalogItemId: 14,
      initialOnHand: 100,
    });
    const line = registerGrnLine(30);
    await InventoryService.receivePurchaseOrderFromGrn(
      manager,
      poId,
      { items: [line] },
      undefined,
      "create"
    );
    expect(inventory.quantityOnHand).toBe(130);
  });

  it("update: accepted 30 → 10 removes 20 from stock", async () => {
    const { manager, inventory, registerGrnLine, poId } = makeReceiveGrnManager({
      poId: 97,
      poItemId: 501,
      catalogItemId: 14,
      initialOnHand: 130,
    });
    const line = registerGrnLine(10);
    const previous = new Map([[501, 30]]);
    await InventoryService.receivePurchaseOrderFromGrn(
      manager,
      poId,
      { items: [line] },
      previous,
      "update"
    );
    expect(inventory.quantityOnHand).toBe(110);
  });

  it("update: accepted 0 → 20 adds 20 to stock", async () => {
    const { manager, inventory, registerGrnLine, poId } = makeReceiveGrnManager({
      poId: 97,
      poItemId: 501,
      catalogItemId: 14,
      initialOnHand: 110,
    });
    const line = registerGrnLine(20);
    const previous = new Map([[501, 0]]);
    await InventoryService.receivePurchaseOrderFromGrn(
      manager,
      poId,
      { items: [line] },
      previous,
      "update"
    );
    expect(inventory.quantityOnHand).toBe(130);
  });
});
