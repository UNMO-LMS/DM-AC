/**
 * Contract Review list ke liye 4 sample records.
 * Usage (backend/ se): npx ts-node --transpile-only src/scripts/seed-contract-reviews.ts
 * Dobara chalane par jo record pehle se hai (customer + part + order) woh skip hota hai.
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { allocateNextContractNumber } from "../utils/sequenceGenerator";

type Seed = {
  customerName: string;
  partNo: string;
  orderNo: string;
  date: string;
  supplementaryInfo: string;
  status: "Pending" | "Approved";
  cancelled?: boolean;
  approvedBy?: string;
  finalApprovalDate?: string;
};

const SEEDS: Seed[] = [
  {
    customerName: "Northern Aerospace Components Ltd",
    partNo: "NAC-4471-B",
    orderNo: "PO-45821",
    date: "2027-01-22",
    supplementaryInfo:
      "Batch of 40 titanium brackets, Rev B drawing. Customer requires material certificates and a first-article inspection report with the delivery.",
    status: "Pending",
  },
  {
    customerName: "Highland Precision Engineering",
    partNo: "HPE-2290-A",
    orderNo: "PO-45907",
    date: "2027-02-05",
    supplementaryInfo:
      "Repeat order of stainless steel pump shafts. Surface finish Ra 0.8 on the bearing journals. Packed individually, no mixed batches.",
    status: "Pending",
  },
  {
    customerName: "Clyde Marine Systems",
    partNo: "CMS-1138-C",
    orderNo: "PO-45610",
    date: "2026-12-30",
    supplementaryInfo:
      "Aluminium bronze valve bodies, 25 off. Pressure test certificate required. Delivery to the Greenock yard, goods-in open 8am to 4pm.",
    status: "Approved",
    approvedBy: "Admin",
    finalApprovalDate: "2026-12-15",
  },
  {
    customerName: "Aberdeen Subsea Tools",
    partNo: "AST-7752-D",
    orderNo: "PO-45733",
    date: "2027-01-15",
    supplementaryInfo:
      "Order withdrawn by the customer after a design change on the housing. A revised drawing and a new purchase order will follow.",
    status: "Pending",
    cancelled: true,
  },
];

async function main() {
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(Contract);
  let added = 0;
  let skipped = 0;

  for (const s of SEEDS) {
    const exists = await repo.findOne({
      where: { customerName: s.customerName, partNo: s.partNo, orderNo: s.orderNo },
    });
    if (exists) {
      console.log(`Skip (already there): ${exists.contractNo} - ${s.customerName}`);
      skipped++;
      continue;
    }
    const contractNo = await allocateNextContractNumber();
    const row = repo.create({
      contractNo,
      customerName: s.customerName,
      partNo: s.partNo,
      orderNo: s.orderNo,
      date: s.date,
      supplementaryInfo: s.supplementaryInfo,
      status: s.status,
      cancellation: s.cancelled ? "Yes" : "No",
      has_customer_po: "Yes",
      approvedBy: s.approvedBy,
      finalApprovalDate: s.finalApprovalDate,
      is_completed: s.status === "Approved",
    } as any);
    await repo.save(row);
    console.log(`Added ${contractNo} - ${s.customerName} (${s.cancelled ? "Cancelled" : s.status})`);
    added++;
  }

  console.log(`Done. Added ${added}, skipped ${skipped}.`);
  await AppDataSource.destroy();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  try { await AppDataSource.destroy(); } catch { /* ignore */ }
  process.exit(1);
});