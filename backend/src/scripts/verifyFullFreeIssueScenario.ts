import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { Item } from "../entity/Item";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import { ItemInventory } from "../entity/ItemInventory";
import { GoodsReceipt } from "../entity/GoodsReceipt";
import { GoodsReceiptItem } from "../entity/GoodsReceiptItem";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { JobMaterialAllocation } from "../entity/JobMaterialAllocation";
import { JobComponentConditionLog } from "../entity/JobComponentConditionLog";
import { RoutingService } from "../services/routingService";
import { InventoryService } from "../services/InventoryService";
import { generateCustomerFreeIssueGrnNumber } from "../services/freeIssueGrnService";
import {
    allocateFreeIssueReplacementAndUnlock,
    assertFreeIssueJobProgressReady,
    assertFreeIssueMaterialReadyForOperation,
    recordBlankPoReplacementReceived,
} from "../services/freeIssueMaterialService";

class RollbackScenario extends Error { }

function assert(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}

async function expectRejected(action: () => Promise<unknown>, expected: string): Promise<string> {
    try {
        await action();
    } catch (error: any) {
        const message = String(error?.message || error);
        assert(message.includes(expected), `Expected rejection containing "${expected}", got "${message}"`);
        return message;
    }
    throw new Error(`Expected rejection containing "${expected}"`);
}

async function main(): Promise<void> {
    await AppDataSource.initialize();
    const report: Record<string, unknown> = {
        scenario: "full-free-issue-quotation-to-replacement-resume",
        mode: "rollback",
        steps: [],
        invariants: {},
    };
    const steps = report.steps as Array<Record<string, unknown>>;

    try {
        await AppDataSource.manager.transaction(async (manager) => {
            const stamp = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
            const customerRepo = manager.getRepository(Customer);
            const itemRepo = manager.getRepository(Item);
            const inventoryRepo = manager.getRepository(ItemInventory);
            const bomRepo = manager.getRepository(BOM);
            const routingRepo = manager.getRepository(Routing);
            const quotationRepo = manager.getRepository(Quotation);
            const quotationItemRepo = manager.getRepository(QuotationItem);
            const salesOrderRepo = manager.getRepository(SalesOrder);
            const salesOrderItemRepo = manager.getRepository(SalesOrderItem);
            const jobRepo = manager.getRepository(SalesOrderItemJob);
            const assignmentRepo = manager.getRepository(JobScheduleAssignment);
            const grnRepo = manager.getRepository(GoodsReceipt);
            const grnItemRepo = manager.getRepository(GoodsReceiptItem);
            const poRepo = manager.getRepository(PurchaseOrder);
            const poItemRepo = manager.getRepository(PurchaseOrderItem);
            const allocationRepo = manager.getRepository(JobMaterialAllocation);
            const conditionRepo = manager.getRepository(JobComponentConditionLog);

            const customer = await customerRepo.save(customerRepo.create({
                customerCode: `TEST-${stamp}`,
                customerName: `Full Scenario Customer ${stamp}`,
                phoneNo: "0000000000",
                emailAddress: `full-scenario-${stamp}@example.invalid`,
                status: "Active",
            }));
            const component = await itemRepo.save(itemRepo.create({
                itemId: `TEST-COMP-${stamp}`,
                itemName: `Test Free-Issue Component ${stamp}`,
                item_type: "Buy Only",
                perUnitPrice: 10,
                default_unit_price: 10,
                unit_of_measure: "Pieces",
                status: "Active",
            }));
            const finished = await itemRepo.save(itemRepo.create({
                itemId: `TEST-FG-${stamp}`,
                itemName: `Test Free-Issue Finished Item ${stamp}`,
                item_type: "Make Sell",
                perUnitPrice: 100,
                default_unit_price: 100,
                unit_of_measure: "Pieces",
                status: "Active",
            }));
            const warehouseInventory = await inventoryRepo.save(inventoryRepo.create({
                itemId: component.id,
                item: component,
                locationId: null,
                quantityOnHand: 25,
                quantityAvailable: 25,
                quantityReserved: 0,
                quantityIncoming: 0,
                quantityDemand: 0,
            }));
            await bomRepo.save(bomRepo.create({
                parentItemId: finished.id,
                parentItem: finished,
                componentItemId: component.id,
                componentItem: component,
                quantityPerUnit: 1,
                unitOfMeasure: "Pieces",
                notes: "Full scenario BOM",
                includeCostInBom: true,
                unitPrice: 10,
            }));
            const route = await routingRepo.save(routingRepo.create({
                itemId: finished.id,
                item: finished,
                operationName: "Scenario Machining",
                operationSequence: 1,
                machineType: "Scenario Machine",
                setupTimeMinutes: 5,
                runtimePerUnitMinutes: 2,
                firstOffRequired: false,
                firstOffDurationMinutes: 0,
                firstOffCost: 0,
                isSubcontracted: false,
            }));
            steps.push({ step: "master-data", customerId: customer.id, componentId: component.id, finishedItemId: finished.id, bomId: (await bomRepo.findOne({ where: { parentItemId: finished.id, componentItemId: component.id } }))?.id, routingId: route.id });

            const quotation = await quotationRepo.save(quotationRepo.create({
                quotation_number: `TEST-Q-${stamp}`,
                customer_id: customer.id,
                customer_name: customer.customerName,
                customer_phone: customer.phoneNo,
                customer_email: customer.emailAddress,
                status: "Won",
                quotation_type: "calculator",
                currency_code: "GBP",
                quoted_date: new Date().toISOString().slice(0, 10),
                auto_status_enabled: false,
                subtotal: 100,
                total_amount: 100,
                include_tax: false,
            }));
            const quotationItem = await quotationItemRepo.save(quotationItemRepo.create({
                quotation,
                item_title: finished.itemName,
                item_subtitle: "Full Free-Issue Scenario",
                itemId: finished.id,
                quantity: 1,
                price: 100,
                total: 100,
                free_issue: true,
                free_issue_components: JSON.stringify([{ itemId: component.id, quantity: 1 }]),
                isWon: true,
            }));
            steps.push({ step: "quotation", quotationId: quotation.id, quotationItemId: quotationItem.id, freeIssue: quotationItem.free_issue });

            const salesOrder = await salesOrderRepo.save(salesOrderRepo.create({
                sales_order_number: `TEST-SO-${stamp}`,
                quotation_id: quotation.id,
                customer_id: customer.id,
                customer_name: customer.customerName,
                customer_phone: customer.phoneNo,
                customer_email: customer.emailAddress,
                status: "In Progress",
                currency_code: "GBP",
                subtotal: 100,
                total_amount: 100,
                include_tax: false,
            }));
            quotation.sales_order_id = salesOrder.id;
            await quotationRepo.save(quotation);
            const salesOrderItem = await salesOrderItemRepo.save(salesOrderItemRepo.create({
                salesOrder,
                itemTitle: finished.itemName,
                itemSubtitle: "Full Free-Issue Scenario",
                itemId: finished.id,
                quotation_item_id: quotationItem.id,
                quantity: 1,
                price: 100,
                total: 100,
                free_issue: true,
                free_issue_components: JSON.stringify([{ itemId: component.id, quantity: 1 }]),
                reserve_qty: 0,
                received_qty: 0,
                fulfillment_mode: "make",
            }));
            steps.push({ step: "sales-order", salesOrderId: salesOrder.id, salesOrderItemId: salesOrderItem.id, quotationLink: quotation.sales_order_id });

            const parentJob = await jobRepo.save(jobRepo.create({
                item: salesOrderItem,
                job_number: `TEST-JOB-${stamp}`,
                status: "Waiting for Free Issue Material",
                priority: "Medium",
                ordered_qty: 1,
                produced_qty: 0,
                shipped_qty: 0,
                job_notes: "Free Issue Material (Customer Supplied)",
                job_type: "Production",
                resourcesAllocated: false,
                sourceType: "free_issue",
                freeIssueExpectedDate: null,
            }));
            const operationJobs = await RoutingService.createOperationJobsFromRouting(
                salesOrderItem.id,
                1,
                parentJob,
                { manager }
            );
            assert(operationJobs.length === 1, "Expected one routing operation job");
            const operationJob = operationJobs[0];
            const machine = await manager.getRepository(Machine).save(manager.getRepository(Machine).create({
                name: `Scenario Machine ${stamp}`,
                code: `TEST-M-${stamp}`,
                machineType: "Scenario Machine",
                status: "active",
                category: "machine",
                setupTimeMinutes: 5,
                isActive: true,
            }));
            const assignment = await assignmentRepo.save(assignmentRepo.create({
                job: operationJob,
                machine,
                schedulingStatus: "setup_ready",
                setupTimeMinutes: 5,
                estimatedRuntimeMinutes: 2,
                assignedQuantity: 1,
                sequenceOrder: 1,
                notes: null,
            }));
            steps.push({ step: "job-routing-assignment", productionJobId: parentJob.id, operationJobId: operationJob.id, operationJobNumber: operationJob.job_number, assignmentId: assignment.id, machineId: machine.id });

            const beforeOnHand = Number(warehouseInventory.quantityOnHand);
            const beforeAvailable = Number(warehouseInventory.quantityAvailable);
            const firstGrnNumber = await generateCustomerFreeIssueGrnNumber(manager, customer.id, customer.customerName);
            const firstGrn = await grnRepo.save(grnRepo.create({
                grnNumber: firstGrnNumber,
                lotNumber: `TEST-FREE-LOT-${stamp}`,
                receivedDate: new Date().toISOString().slice(0, 10),
                receivedBy: "Full scenario",
                status: "Received",
                totalReceivedQty: 1,
                totalAcceptedQty: 1,
                totalRejectedQty: 0,
                jobId: parentJob.id,
            }));
            const firstGrnItem = await grnItemRepo.save(grnItemRepo.create({
                goodsReceiptId: firstGrn.id,
                itemId: component.id,
                receivedQty: 1,
                acceptedQty: 1,
                remainingQty: 1,
                ownershipSource: "customer_free_issue",
                qualityStatus: "Passed",
            }));
            await InventoryService.allocateFromBatch(manager, parentJob.id, component.id, firstGrnItem.id, 1);
            const afterAllocation = await inventoryRepo.findOneByOrFail({ id: warehouseInventory.id });
            assert(Number(afterAllocation.quantityOnHand) === beforeOnHand, "Warehouse on-hand changed during free-issue allocation");
            assert(Number(afterAllocation.quantityAvailable) === beforeAvailable, "Warehouse available changed during free-issue allocation");
            parentJob.resourcesAllocated = true;
            parentJob.allocationDate = new Date();
            parentJob.freeIssueReceivedDate = new Date().toISOString().slice(0, 10);
            parentJob.status = "Active";
            await jobRepo.save(parentJob);
            steps.push({ step: "free-issue-receive-allocate", grnId: firstGrn.id, grnNumber: firstGrnNumber, grnItemId: firstGrnItem.id, warehouseOnHandUnchanged: true });

            const progressBeforeDestroy = await assertFreeIssueJobProgressReady(manager, parentJob.id, true).then(() => "allowed");
            const allocation = await allocationRepo.findOneOrFail({ where: { jobId: parentJob.id, itemId: component.id } });
            allocation.quantityAllocated = 0;
            allocation.quantityDestroyed = 1;
            await allocationRepo.save(allocation);
            const destruction = await conditionRepo.save(conditionRepo.create({
                jobId: parentJob.id,
                itemId: component.id,
                conditionType: "destroyed",
                quantity: 1,
                replacementResolved: false,
                notes: "Tool/material breakage: customer free-issue component destroyed; operation stopped",
            }));
            assignment.schedulingStatus = "paused";
            assignment.notes = JSON.stringify({
                _toolBreakageBlock: {
                    id: `TEST-BREAK-${stamp}`,
                    isBlocked: true,
                    toolItemId: component.id,
                    toolName: "Customer Free-Issue Component",
                    brokenQuantity: 1,
                    continuedRunning: false,
                    reason: "Destroyed material",
                },
                _latestComment: "Customer material destroyed - HALTED",
            });
            await assignmentRepo.save(assignment);
            const setupBlocked = await expectRejected(() => assertFreeIssueMaterialReadyForOperation(manager, assignment, "setup"), "customer material is unresolved");
            const progressBlocked = await expectRejected(() => assertFreeIssueJobProgressReady(manager, parentJob.id, true), "no customer free-issue material remains allocated");
            steps.push({ step: "destroy-and-halt", destructionLogId: destruction.id, progressBeforeDestroy, setupBlocked, progressBlocked, assignmentStatus: assignment.schedulingStatus });

            const blankPo = await poRepo.save(poRepo.create({
                poNumber: `TEST-BPO-${stamp}`,
                customerId: customer.id,
                vendorId: null,
                salesOrderId: salesOrder.id,
                salesOrderItemJobId: parentJob.id,
                jobScheduleAssignmentId: assignment.id,
                createdDate: new Date(),
                status: "Draft",
                poType: "Blank PO",
                createdByUserId: 1,
                additionalNote: "Delayed replacement for destroyed customer free-issue material",
            }));
            await poItemRepo.save(poItemRepo.create({
                poId: blankPo.id,
                itemId: component.id,
                itemNumber: component.itemId,
                itemDescription: component.itemName,
                unitPrice: 0,
                orderQuantity: 1,
                pieces: 1,
                subtotal: 0,
            }));
            const secondGrnNumber = await generateCustomerFreeIssueGrnNumber(manager, customer.id, customer.customerName);
            const replacementGrn = await grnRepo.save(grnRepo.create({
                poId: blankPo.id,
                jobId: parentJob.id,
                grnNumber: secondGrnNumber,
                lotNumber: `TEST-BPO-LOT-${stamp}`,
                receivedDate: new Date().toISOString().slice(0, 10),
                receivedBy: "Full scenario",
                status: "Received",
                totalReceivedQty: 1,
                totalAcceptedQty: 1,
                totalRejectedQty: 0,
            }));
            const replacementItem = await grnItemRepo.save(grnItemRepo.create({
                goodsReceiptId: replacementGrn.id,
                itemId: component.id,
                receivedQty: 1,
                acceptedQty: 1,
                remainingQty: 1,
                ownershipSource: "blank_po_replacement",
                qualityStatus: "Passed",
            }));
            replacementGrn.items = [replacementItem];
            await recordBlankPoReplacementReceived(manager, blankPo, replacementGrn);
            const stillBlockedAfterReceipt = await expectRejected(() => assertFreeIssueMaterialReadyForOperation(manager, assignment, "resume"), "customer material is unresolved");
            steps.push({ step: "delayed-bpo-receipt", blankPoId: blankPo.id, blankPoNumber: blankPo.poNumber, replacementGrnId: replacementGrn.id, replacementGrnNumber: secondGrnNumber, stillBlockedAfterReceipt });

            await allocateFreeIssueReplacementAndUnlock(manager, parentJob.id, salesOrderItem.id, [{ itemId: component.id, qtyToAdd: 1 }], "Full scenario admin");
            const resolvedDestruction = await conditionRepo.findOneByOrFail({ id: destruction.id });
            const refreshedAssignment = await assignmentRepo.findOneByOrFail({ id: assignment.id });
            const replacementRemaining = await grnItemRepo.findOneByOrFail({ id: replacementItem.id });
            assert(resolvedDestruction.replacementResolved, "Replacement destruction log was not resolved");
            assert(Number(replacementRemaining.remainingQty) === 0, "Replacement GRN pool was not consumed");
            await assertFreeIssueMaterialReadyForOperation(manager, refreshedAssignment, "resume");
            const finalInventory = await inventoryRepo.findOneByOrFail({ id: warehouseInventory.id });
            assert(Number(finalInventory.quantityOnHand) === beforeOnHand, "Warehouse on-hand changed during replacement flow");
            assert(Number(finalInventory.quantityAvailable) === beforeAvailable, "Warehouse available changed during replacement flow");
            const audit = {
                customerId: customer.id,
                quotationId: quotation.id,
                quotationItemId: quotationItem.id,
                salesOrderId: salesOrder.id,
                salesOrderItemId: salesOrderItem.id,
                productionJobId: parentJob.id,
                operationJobId: operationJob.id,
                assignmentId: assignment.id,
                bomId: (await bomRepo.findOneOrFail({ where: { parentItemId: finished.id, componentItemId: component.id } })).id,
                routingId: route.id,
                firstGrnNumber,
                secondGrnNumber,
                warehouseBefore: { onHand: beforeOnHand, available: beforeAvailable },
                warehouseAfter: { onHand: Number(finalInventory.quantityOnHand), available: Number(finalInventory.quantityAvailable) },
                replacementResolved: resolvedDestruction.replacementResolved,
                resumeReady: true,
            };
            report.invariants = {
                quotationToSalesOrder: quotation.sales_order_id === salesOrder.id,
                salesOrderLineToJob: parentJob.item?.id === salesOrderItem.id,
                freeIssueGrnSequence: Number(secondGrnNumber.split("-").pop()) === Number(firstGrnNumber.split("-").pop()) + 1,
                warehouseUntouched: beforeOnHand === Number(finalInventory.quantityOnHand) && beforeAvailable === Number(finalInventory.quantityAvailable),
                replacementResolved: resolvedDestruction.replacementResolved,
                operationResumeReady: true,
            };
            report.audit = audit;
            steps.push({ step: "replacement-allocate-resume", resolvedDestruction: resolvedDestruction.replacementResolved, replacementRemaining: Number(replacementRemaining.remainingQty), warehouseUntouched: true, resumeReady: true });

            throw new RollbackScenario("rollback complete");
        });
    } catch (error) {
        if (!(error instanceof RollbackScenario)) throw error;
        console.log(JSON.stringify({ ...report, result: "PASS", rolledBack: true }, null, 2));
        return;
    } finally {
        await AppDataSource.destroy();
    }
}

void main().catch((error) => {
    console.error(JSON.stringify({ result: "FAIL", message: error?.message || String(error) }, null, 2));
    process.exitCode = 1;
});
