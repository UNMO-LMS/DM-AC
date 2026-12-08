import { AppDataSource } from "../src/config/data-source";
import {
  allocateNextQuotationNumber,
  allocateNextSalesOrderNumber,
  allocateNextPurchaseOrderNumber,
  allocateNextProductionJobNumber,
} from "../src/utils/sequenceGenerator";

async function runSimulation() {
  await AppDataSource.initialize();
  console.log("🚀 Starting Concurrent Number Allocation Simulation...\n");

  try {
    // 1. Simulate 10 concurrent Quotation Number allocations
    console.log("Testing 10 concurrent Quotation number allocations...");
    const quotePromises = Array.from({ length: 10 }, (_, i) =>
      allocateNextQuotationNumber({
        requestedNumber: "QT-78735", // All 10 start with the exact same stale prefetched number
        isCustom: false,
      })
    );
    const quoteResults = await Promise.all(quotePromises);
    console.log("Allocated Quotation Numbers:", quoteResults);
    const uniqueQuotes = new Set(quoteResults);
    if (uniqueQuotes.size !== quoteResults.length) {
      throw new Error(`Duplicate quotation numbers detected! ${quoteResults.join(", ")}`);
    }
    console.log("✅ All 10 Quotation allocations are completely unique!\n");

    // 2. Simulate 10 concurrent Sales Order Number allocations
    console.log("Testing 10 concurrent Sales Order number allocations...");
    const soPromises = Array.from({ length: 10 }, (_, i) =>
      allocateNextSalesOrderNumber({
        requestedNumber: "SO-0050", // All 10 start with the exact same stale number
        isCustom: false,
      })
    );
    const soResults = await Promise.all(soPromises);
    console.log("Allocated Sales Order Numbers:", soResults);
    const uniqueSos = new Set(soResults);
    if (uniqueSos.size !== soResults.length) {
      throw new Error(`Duplicate sales order numbers detected! ${soResults.join(", ")}`);
    }
    console.log("✅ All 10 Sales Order allocations are completely unique!\n");

    // 3. Simulate 10 concurrent Purchase Order Number allocations
    console.log("Testing 10 concurrent Purchase Order number allocations...");
    const poPromises = Array.from({ length: 10 }, (_, i) =>
      allocateNextPurchaseOrderNumber({
        requestedNumber: "PO#00050",
        isCustom: false,
      })
    );
    const poResults = await Promise.all(poPromises);
    console.log("Allocated Purchase Order Numbers:", poResults);
    const uniquePos = new Set(poResults);
    if (uniquePos.size !== poResults.length) {
      throw new Error(`Duplicate purchase order numbers detected! ${poResults.join(", ")}`);
    }
    console.log("✅ All 10 Purchase Order allocations are completely unique!\n");

    // 4. Simulate 10 concurrent Production Job Number allocations
    console.log("Testing 10 concurrent Production Job number allocations...");
    const jobPromises = Array.from({ length: 10 }, () =>
      allocateNextProductionJobNumber()
    );
    const jobResults = await Promise.all(jobPromises);
    console.log("Allocated Job Numbers:", jobResults);
    const uniqueJobs = new Set(jobResults);
    if (uniqueJobs.size !== jobResults.length) {
      throw new Error(`Duplicate job numbers detected! ${jobResults.join(", ")}`);
    }
    console.log("✅ All 10 Production Job allocations are completely unique!\n");

    // 5. Simulate 10 concurrent Contract Number allocations
    console.log("Testing 10 concurrent Contract number allocations...");
    const { allocateNextContractNumber, allocateNextInspectionNumber, allocateNextItemId, allocateNextLotNumber } = await import("../src/utils/sequenceGenerator");
    const contractPromises = Array.from({ length: 10 }, () =>
      allocateNextContractNumber()
    );
    const contractResults = await Promise.all(contractPromises);
    console.log("Allocated Contract Numbers:", contractResults);
    const uniqueContracts = new Set(contractResults);
    if (uniqueContracts.size !== contractResults.length) {
      throw new Error(`Duplicate contract numbers detected! ${contractResults.join(", ")}`);
    }
    console.log("✅ All 10 Contract allocations are completely unique!\n");

    // 6. Simulate 10 concurrent Quality Inspection Number allocations
    console.log("Testing 10 concurrent Quality Inspection number allocations...");
    const qcPromises = Array.from({ length: 10 }, () =>
      allocateNextInspectionNumber({ requestedNumber: "QC-2026-00001", isCustom: false })
    );
    const qcResults = await Promise.all(qcPromises);
    console.log("Allocated QC Numbers:", qcResults);
    const uniqueQcs = new Set(qcResults);
    if (uniqueQcs.size !== qcResults.length) {
      throw new Error(`Duplicate QC numbers detected! ${qcResults.join(", ")}`);
    }
    console.log("✅ All 10 Quality Inspection allocations are completely unique!\n");

    // 7. Simulate 10 concurrent Item ID allocations
    console.log("Testing 10 concurrent Item ID allocations...");
    const itemPromises = Array.from({ length: 10 }, () =>
      allocateNextItemId({ requestedNumber: "IT#0001", isCustom: false })
    );
    const itemResults = await Promise.all(itemPromises);
    console.log("Allocated Item IDs:", itemResults);
    const uniqueItems = new Set(itemResults);
    if (uniqueItems.size !== itemResults.length) {
      throw new Error(`Duplicate Item IDs detected! ${itemResults.join(", ")}`);
    }
    console.log("✅ All 10 Item ID allocations are completely unique!\n");

    // 8. Simulate 10 concurrent Goods Receipt Lot allocations
    console.log("Testing 10 concurrent Goods Receipt Lot allocations...");
    const lotPromises = Array.from({ length: 10 }, () =>
      allocateNextLotNumber()
    );
    const lotResults = await Promise.all(lotPromises);
    console.log("Allocated Lot Numbers:", lotResults);
    const uniqueLots = new Set(lotResults);
    if (uniqueLots.size !== lotResults.length) {
      throw new Error(`Duplicate Lot numbers detected! ${lotResults.join(", ")}`);
    }
    console.log("✅ All 10 Goods Receipt Lot allocations are completely unique!\n");

    console.log("🎉 ALL CONCURRENT ALLOCATION TESTS PASSED PERFECTLY!");
  } finally {
    await AppDataSource.destroy();
  }
}

runSimulation().catch((err) => {
  console.error("Simulation failed:", err);
  process.exit(1);
});
