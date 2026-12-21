# change15.ps1 - Contract Review list ke liye 4 sample records add karta hai (Pending x2, Approved x1, Cancelled x1)
# Sirf data insert hota hai. Backend ka koi maujooda code change nahi hota:
# ek NAYI seed file banti hai (backend\src\scripts\seed-contract-reviews.ts) aur phir chalti hai.
# Code2 folder se chalayen. Backup folder nahi banta. Dobara chalane par duplicate nahi bante.
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$backend = Join-Path $root 'backend'
$dsPath = Join-Path $backend 'src\config\data-source.ts'
if (-not (Test-Path -LiteralPath $dsPath)) { throw "backend\src\config\data-source.ts nahi mili (Code2 folder se chalayen): $dsPath" }
$hasModules = (Test-Path -LiteralPath (Join-Path $root 'node_modules\ts-node')) -or (Test-Path -LiteralPath (Join-Path $backend 'node_modules\ts-node'))
if (-not $hasModules) { throw 'ts-node nahi mila (root ya backend ke node_modules mein). Pehle Code2 folder mein npm install chalayein.' }
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) { throw 'npx nahi mila (Node.js install hona chahiye).' }

$seedPath = Join-Path $backend 'src\scripts\seed-contract-reviews.ts'
$seed = @'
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
'@.Replace("`r`n", "`n")

[System.IO.File]::WriteAllText($seedPath, $seed, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Seed file likhi: $seedPath" -ForegroundColor Green

Push-Location $backend
try {
  & npx ts-node --transpile-only src/scripts/seed-contract-reviews.ts
  if ($LASTEXITCODE -ne 0) { throw "Seed script fail hui (exit code $LASTEXITCODE). MariaDB chal raha hai aur backend\.env sahi hai?" }
} finally {
  Pop-Location
}
Write-Host 'change15 complete. Contract Review page refresh karein (F5).' -ForegroundColor Green