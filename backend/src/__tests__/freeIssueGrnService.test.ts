import {
    generateCustomerFreeIssueGrnNumber,
    getOrCreateFreeIssueCustomerTag,
} from "../services/freeIssueGrnService";
import { Customer } from "../entity/Customer";
import { CustomerFreeIssueSequence } from "../entity/CustomerFreeIssueSequence";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { ItemInventory } from "../entity/ItemInventory";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { InventoryService } from "../services/InventoryService";
import {
    assertFreeIssueJobProgressReady,
    assertFreeIssueMaterialReadyForOperation,
    computeReplacementReceivedPendingAllocation,
} from "../services/freeIssueMaterialService";

function makeManager(customer: Partial<Customer>, existingCustomers: Partial<Customer>[] = [], nextSequence = 1) {
    const savedCustomer = { id: 1, customerName: "Alpha Beta", customerCode: "", freeIssueTag: null, ...customer } as Customer;
    const customerRepo = {
        findOne: jest.fn(async () => savedCustomer),
        find: jest.fn(async () => [savedCustomer, ...existingCustomers]),
    };
    const sequence = { id: 1, customerId: savedCustomer.id, tag: "", nextSequence } as CustomerFreeIssueSequence;
    const sequenceRepo = {
        findOne: jest.fn(async () => sequence),
        save: jest.fn(async (value: CustomerFreeIssueSequence) => value),
    };
    return {
        manager: {
            findOne: jest.fn(async () => savedCustomer),
            getRepository: jest.fn((entity: unknown) => entity === Customer ? customerRepo : sequenceRepo),
            save: jest.fn(async (_entity: unknown, value: Customer) => value),
            query: jest.fn(async () => undefined),
        } as any,
        savedCustomer,
        sequence,
    };
}

describe("freeIssueGrnService", () => {
    it("prefers the customer keyword", async () => {
        const { manager } = makeManager({ industry: "ZX", freeIssueTag: "OLD" });
        await expect(getOrCreateFreeIssueCustomerTag(manager, 1)).resolves.toBe("ZX");
    });

    it("falls back to CUST when no customer keyword exists", async () => {
        const { manager } = makeManager({ customerCode: "CUST9" });
        await expect(getOrCreateFreeIssueCustomerTag(manager, 1)).resolves.toBe("CUST");
    });

    it("uses the keyword and avoids collisions", async () => {
        const { manager } = makeManager(
            { industry: "AB", customerName: "Alpha Beta" },
            [
                { id: 2, industry: "AB", freeIssueTag: null },
                { id: 3, industry: "", freeIssueTag: "AB2" },
            ]
        );
        await expect(getOrCreateFreeIssueCustomerTag(manager, 1)).resolves.toBe("AB3");
    });

    it("generates sequential customer-tagged GRNs", async () => {
        const { manager } = makeManager({ industry: "AC", customerCode: "CUST9" });
        await expect(generateCustomerFreeIssueGrnNumber(manager, 1)).resolves.toBe("GRN-FREE-AC-001");
        await expect(generateCustomerFreeIssueGrnNumber(manager, 1)).resolves.toBe("GRN-FREE-AC-002");
    });

    it("does not change warehouse inventory when allocating customer-owned material", async () => {
        const grnItem = {
            id: 10,
            remainingQty: 3,
            ownershipSource: "customer_free_issue",
            goodsReceipt: { grnNumber: "GRN-FREE-AC-001" },
        } as any;
        const inventory = { itemId: 9, quantityOnHand: 20, quantityAvailable: 20 } as ItemInventory;
        const manager = {
            findOne: jest.fn(async (entity: unknown) => entity === GoodsReceiptItem ? grnItem : inventory),
            save: jest.fn(async (value: unknown) => value),
            create: jest.fn((_entity: unknown, value: unknown) => value),
        } as any;

        await InventoryService.allocateFromBatch(manager, 7, 9, 10, 2, true);

        expect(grnItem.remainingQty).toBe(1);
        expect(inventory.quantityOnHand).toBe(20);
        expect(inventory.quantityAvailable).toBe(20);
        expect(manager.save).toHaveBeenCalledTimes(1);
    });

    it("blocks setup and progress for unresolved or empty customer material", async () => {
        const assignment = {
            notes: JSON.stringify({ _toolBreakageBlock: { isBlocked: true, toolName: "Customer billet" } }),
            job: { id: 7, item: { free_issue: true } },
        } as any;
        const manager = { getRepository: jest.fn() } as any;

        await expect(assertFreeIssueMaterialReadyForOperation(manager, assignment, "setup"))
            .rejects.toThrow("customer material is unresolved");

        const emptyManager = {
            getRepository: jest.fn(() => ({
                count: jest.fn(async () => 0),
                findOne: jest.fn(async () => null),
                find: jest.fn(async () => []),
            })),
        } as any;
        await expect(assertFreeIssueJobProgressReady(emptyManager, 7, true))
            .rejects.toThrow("no customer free-issue material remains allocated");
    });

    it("allows setup progress after destruction when the machinist continued the operation", async () => {
        const allocationRepo = {
            count: jest.fn(async () => 0),
            find: jest.fn(async () => []),
        };
        const jobRepo = {
            findOne: jest.fn(async () => ({ parentJobId: null })),
        };
        const assignmentRepo = {
            find: jest.fn(async () => [
                { notes: JSON.stringify({ _toolBreakageAlert: { continuedRunning: true } }) },
            ]),
        };
        const conditionLogRepo = {
            find: jest.fn(async () => [
                { itemId: 9, conditionType: "destroyed", replacementResolved: false, quantity: 1 },
            ]),
        };
        const manager = {
            getRepository: jest.fn((entity: unknown) => {
                if (entity === JobMaterialAllocation) return allocationRepo;
                if (entity === JobScheduleAssignment) return assignmentRepo;
                if (entity === JobComponentConditionLog) return conditionLogRepo;
                return jobRepo;
            }),
        } as any;

        await expect(
            assertFreeIssueJobProgressReady(manager, 7, true, { schedulingStatus: "setup_ready" })
        ).resolves.toBeUndefined();
    });

    it("blocks runtime when material was destroyed during continued setup", async () => {
        const assignment = {
            notes: JSON.stringify({ _toolBreakageAlert: { continuedRunning: true } }),
            job: { id: 7, item: { free_issue: true } },
        } as any;
        const allocationRepo = {
            find: jest.fn(async () => []),
        };
        const conditionLogRepo = {
            find: jest.fn(async () => [
                { itemId: 9, conditionType: "destroyed", replacementResolved: false, quantity: 1 },
            ]),
        };
        const manager = {
            getRepository: jest.fn((entity: unknown) => {
                if (entity === JobMaterialAllocation) return allocationRepo;
                if (entity === JobComponentConditionLog) return conditionLogRepo;
                return { find: jest.fn(async () => []) };
            }),
        } as any;

        await expect(assertFreeIssueMaterialReadyForOperation(manager, assignment, "runtime"))
            .rejects.toThrow("Cannot start runtime");
    });
});

describe("computeReplacementReceivedPendingAllocation", () => {
    it("returns 0 when BOM is met and destroys are resolved despite surplus Blank PO GRN", () => {
        const pending = computeReplacementReceivedPendingAllocation(
            0,
            2,
            1,
            1,
            [{ replacementResolved: true, quantity: 5, notes: "Replacement allocated" }]
        );
        expect(pending).toBe(0);
    });

    it("returns 0 when replacement is needed but no extra pool exists", () => {
        const pending = computeReplacementReceivedPendingAllocation(
            0,
            0,
            0,
            1,
            [{ replacementResolved: false, quantity: 1, notes: "Operation halted" }]
        );
        expect(pending).toBe(0);
    });

    it("allocates from Blank PO pool when replacement is needed after destruction", () => {
        const pending = computeReplacementReceivedPendingAllocation(
            0,
            2,
            0,
            1,
            [{ replacementResolved: false, quantity: 1, notes: "Blank PO received" }]
        );
        expect(pending).toBe(1);
    });

    it("does not treat initial unallocated GRN-FREE pool as replacement received", () => {
        const pending = computeReplacementReceivedPendingAllocation(
            1,
            0,
            0,
            1,
            []
        );
        expect(pending).toBe(0);
    });

    it("classifies Blank PO GRNs with GRN-FREE numbers as blank_po_replacement", () => {
        const { classifyCustomerOwnedGrnLine, isBlankPurchaseOrder } = require("../services/freeIssueMaterialService");
        expect(classifyCustomerOwnedGrnLine("customer_free_issue", 12, null)).toBe("blank_po_replacement");
        expect(classifyCustomerOwnedGrnLine("blank_po_replacement", null, null)).toBe("blank_po_replacement");
        expect(classifyCustomerOwnedGrnLine("customer_free_issue", null, null)).toBe("customer_free_issue");
        expect(classifyCustomerOwnedGrnLine("customer_free_issue", 12, 99)).toBe("customer_free_issue");
        expect(isBlankPurchaseOrder({ customerId: 1, vendorId: 5 })).toBe(false);
        expect(isBlankPurchaseOrder({ customerId: 1, vendorId: null })).toBe(true);
        expect(isBlankPurchaseOrder({ poNumber: "BPO-1001", vendorId: null })).toBe(true);
    });

    it("returns 0 for unresolved destruction when only initial GRN-FREE pool exists", () => {
        const pending = computeReplacementReceivedPendingAllocation(
            1,
            0,
            0,
            1,
            [{ replacementResolved: false, quantity: 1, notes: "Operation halted" }]
        );
        expect(pending).toBe(0);
    });
});