import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";

/**
 * In-process async mutex to serialize number generation requests
 * across concurrent asynchronous event loop turns.
 */
class SimpleAsyncMutex {
  private queue: Promise<void> = Promise.resolve();

  async runExclusive<T>(callback: () => Promise<T>): Promise<T> {
    let release: () => void;
    const nextInQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    const previousQueue = this.queue;
    this.queue = this.queue.then(() => nextInQueue);

    await previousQueue;
    try {
      return await callback();
    } finally {
      release!();
    }
  }
}

/**
 * Tracks in-flight allocated numbers in-memory to prevent concurrent requests
 * from receiving the identical number before previous transactions commit.
 */
class InFlightSet {
  private set = new Set<string>();

  has(val?: string | null): boolean {
    if (!val) return false;
    return this.set.has(val.trim().toUpperCase());
  }

  add(val?: string | null, ttlMs = 45000): void {
    if (!val) return;
    const key = val.trim().toUpperCase();
    this.set.add(key);
    setTimeout(() => {
      this.set.delete(key);
    }, ttlMs).unref?.();
  }

  delete(val?: string | null): void {
    if (!val) return;
    this.set.delete(val.trim().toUpperCase());
  }

  getAll(): string[] {
    return Array.from(this.set);
  }
}

const quotationMutex = new SimpleAsyncMutex();
const salesOrderMutex = new SimpleAsyncMutex();
const purchaseOrderMutex = new SimpleAsyncMutex();
const jobMutex = new SimpleAsyncMutex();
const contractMutex = new SimpleAsyncMutex();
const inspectionMutex = new SimpleAsyncMutex();
const itemMutex = new SimpleAsyncMutex();
const lotMutex = new SimpleAsyncMutex();
const grnMutex = new SimpleAsyncMutex();

const inFlightQuotations = new InFlightSet();
const inFlightSalesOrders = new InFlightSet();
const inFlightPurchaseOrders = new InFlightSet();
const inFlightJobs = new InFlightSet();
const inFlightContracts = new InFlightSet();
const inFlightInspections = new InFlightSet();
const inFlightItemIds = new InFlightSet();
const inFlightLotNumbers = new InFlightSet();
const inFlightGrnNumbers = new InFlightSet();

/** Check if an error represents a database unique constraint violation */
export function isDuplicateKeyError(err: any): boolean {
  if (!err) return false;
  const msg = String(err.message || "");
  const code = String(err.code || err.errno || "");
  return (
    code === "ER_DUP_ENTRY" ||
    code === "1062" ||
    code === "23505" ||
    /duplicate entry/i.test(msg) ||
    /unique constraint/i.test(msg)
  );
}

/**
 * Execute an operation with automatic retries on unique constraint collisions
 */
export async function withCollisionRetry<T>(
  operation: (attempt: number) => Promise<T>,
  maxRetries = 5
): Promise<T> {
  let lastError: any;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation(attempt);
    } catch (err: any) {
      lastError = err;
      if (isDuplicateKeyError(err) && attempt < maxRetries) {
        // Jitter delay before retry to avoid lock-step retries
        await new Promise((resolve) => setTimeout(resolve, 15 * attempt + Math.floor(Math.random() * 25)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

// =========================================================================
// 1. QUOTATION NUMBERS (QT-xxxxx)
// =========================================================================

export function isAutoQuotationNumber(value?: string | null): boolean {
  if (!value) return true;
  const v = String(value).trim();
  return /^QT-\d+$/i.test(v);
}

export async function getNextQuotationNumberInternal(manager?: EntityManager): Promise<string> {
  const runner = manager || AppDataSource.manager;
  const rows = await runner.query(`SELECT quotation_number FROM quotations`);
  let maxN = 0;
  for (const r of rows) {
    const m = String(r.quotation_number || "").match(/\d+/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (n > maxN && n <= 9999999) maxN = n;
    }
  }
  for (const inFlight of inFlightQuotations.getAll()) {
    const m = inFlight.match(/\d+/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (n > maxN && n <= 9999999) maxN = n;
    }
  }
  let candidate = maxN + 1;
  while (inFlightQuotations.has(`QT-${String(candidate).padStart(5, "0")}`)) {
    candidate++;
  }
  return `QT-${String(candidate).padStart(5, "0")}`;
}

export async function allocateNextQuotationNumber(opts: {
  manager?: EntityManager;
  requestedNumber?: string | null;
  isCustom?: boolean;
}): Promise<string> {
  return quotationMutex.runExclusive(async () => {
    const runner = opts.manager || AppDataSource.manager;
    const raw = (opts.requestedNumber || "").trim();

    // If marked custom or doesn't match standard prefix, check uniqueness
    if (opts.isCustom || (raw && !isAutoQuotationNumber(raw))) {
      const existing = await runner.query(
        `SELECT id FROM quotations WHERE quotation_number = ? LIMIT 1`,
        [raw]
      );
      if ((existing && existing.length > 0) || inFlightQuotations.has(raw)) {
        const err: any = new Error("Quotation number already exists");
        err.isCustomDuplicate = true;
        throw err;
      }
      inFlightQuotations.add(raw);
      return raw;
    }

    // Auto-sequential mode:
    // If a requested sequential number was provided, check if it's still available in DB and not in-flight.
    if (raw && isAutoQuotationNumber(raw)) {
      if (!inFlightQuotations.has(raw)) {
        const existing = await runner.query(
          `SELECT id FROM quotations WHERE quotation_number = ? LIMIT 1`,
          [raw]
        );
        if (!existing || existing.length === 0) {
          inFlightQuotations.add(raw);
          return raw;
        }
      }
    }

    // Otherwise calculate fresh max + 1
    const allocated = await getNextQuotationNumberInternal(runner);
    inFlightQuotations.add(allocated);
    return allocated;
  });
}

// =========================================================================
// 2. SALES ORDER NUMBERS (SO-xxxx)
// =========================================================================

export function isAutoSalesOrderNumber(value?: string | null): boolean {
  if (!value) return true;
  const v = String(value).trim();
  return /^SO-\d+$/i.test(v);
}

export async function getNextSalesOrderNumberInternal(manager?: EntityManager): Promise<string> {
  const runner = manager || AppDataSource.manager;
  const rows = await runner.query(`SELECT sales_order_number FROM sales_orders`);
  let maxN = 0;
  for (const r of rows) {
    const m = String(r.sales_order_number || "").match(/\d+/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (n > maxN && n <= 9999999) maxN = n;
    }
  }
  for (const inFlight of inFlightSalesOrders.getAll()) {
    const m = inFlight.match(/\d+/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (n > maxN && n <= 9999999) maxN = n;
    }
  }
  let candidate = maxN + 1;
  while (inFlightSalesOrders.has(`SO-${String(candidate).padStart(4, "0")}`)) {
    candidate++;
  }
  return `SO-${String(candidate).padStart(4, "0")}`;
}

export async function allocateNextSalesOrderNumber(opts: {
  manager?: EntityManager;
  requestedNumber?: string | null;
  isCustom?: boolean;
}): Promise<string> {
  return salesOrderMutex.runExclusive(async () => {
    const runner = opts.manager || AppDataSource.manager;
    const raw = (opts.requestedNumber || "").trim();

    if (opts.isCustom || (raw && !isAutoSalesOrderNumber(raw))) {
      const existing = await runner.query(
        `SELECT id FROM sales_orders WHERE sales_order_number = ? LIMIT 1`,
        [raw]
      );
      if ((existing && existing.length > 0) || inFlightSalesOrders.has(raw)) {
        const err: any = new Error("Sales order number already exists");
        err.isCustomDuplicate = true;
        throw err;
      }
      inFlightSalesOrders.add(raw);
      return raw;
    }

    if (raw && isAutoSalesOrderNumber(raw)) {
      if (!inFlightSalesOrders.has(raw)) {
        const existing = await runner.query(
          `SELECT id FROM sales_orders WHERE sales_order_number = ? LIMIT 1`,
          [raw]
        );
        if (!existing || existing.length === 0) {
          inFlightSalesOrders.add(raw);
          return raw;
        }
      }
    }

    const allocated = await getNextSalesOrderNumberInternal(runner);
    inFlightSalesOrders.add(allocated);
    return allocated;
  });
}

// =========================================================================
// 3. PURCHASE ORDER NUMBERS (PO#xxxxx)
// =========================================================================

export function isAutoPurchaseOrderNumber(value?: string | null): boolean {
  if (!value) return true;
  const v = String(value).trim();
  return /^PO#\d+$/i.test(v) || /^PO-\d+$/i.test(v) || /^PO\d+$/i.test(v);
}

export async function getNextPurchaseOrderNumberInternal(
  manager?: EntityManager,
  lastUsedHint?: string | null
): Promise<string> {
  const runner = manager || AppDataSource.manager;
  const rows = await runner.query(`SELECT po_number FROM purchase_orders`);

  const usedNums = new Set<number>();
  let maxNum = 0;
  for (const r of rows) {
    const m = String(r.po_number || "").match(/\d+/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (!Number.isNaN(n) && n <= 999999) {
        usedNums.add(n);
        if (n > maxNum) maxNum = n;
      }
    }
  }

  for (const inFlight of inFlightPurchaseOrders.getAll()) {
    const m = inFlight.match(/\d+/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (!Number.isNaN(n) && n <= 999999) {
        usedNums.add(n);
        if (n > maxNum) maxNum = n;
      }
    }
  }

  let lastUsedNum = 0;
  let lastUsedWidth = 0;
  if (lastUsedHint) {
    const m = String(lastUsedHint).match(/\d+/);
    if (m) {
      const digits = m[0];
      const n = parseInt(digits, 10);
      if (!Number.isNaN(n) && n <= 999999) lastUsedNum = n;
      if (digits) lastUsedWidth = digits.length;
    }
  } else {
    const lastRow = await runner.query(
      `SELECT po_number FROM purchase_orders ORDER BY id DESC LIMIT 1`
    );
    const lastValue = lastRow?.[0]?.po_number || "";
    const m = String(lastValue).match(/\d+/);
    if (m) {
      const digits = m[0];
      const n = parseInt(digits, 10);
      if (!Number.isNaN(n) && n <= 999999) lastUsedNum = n;
      if (digits) lastUsedWidth = digits.length;
    }
  }

  if (lastUsedNum === 0) lastUsedNum = maxNum;
  let next = lastUsedNum + 1;
  while (usedNums.has(next) || inFlightPurchaseOrders.has(`PO#${String(next).padStart(lastUsedWidth || 5, "0")}`)) {
    next += 1;
  }
  const width = lastUsedWidth || 5;
  return `PO#${String(next).padStart(width, "0")}`;
}

export async function allocateNextPurchaseOrderNumber(opts: {
  manager?: EntityManager;
  requestedNumber?: string | null;
  isCustom?: boolean;
  lastUsedHint?: string | null;
}): Promise<string> {
  return purchaseOrderMutex.runExclusive(async () => {
    const runner = opts.manager || AppDataSource.manager;
    const raw = (opts.requestedNumber || "").trim();

    if (opts.isCustom || (raw && !isAutoPurchaseOrderNumber(raw))) {
      const existing = await runner.query(
        `SELECT id FROM purchase_orders WHERE po_number = ? LIMIT 1`,
        [raw]
      );
      if ((existing && existing.length > 0) || inFlightPurchaseOrders.has(raw)) {
        const err: any = new Error("Purchase order number already exists");
        err.isCustomDuplicate = true;
        throw err;
      }
      inFlightPurchaseOrders.add(raw);
      return raw;
    }

    if (raw && isAutoPurchaseOrderNumber(raw)) {
      if (!inFlightPurchaseOrders.has(raw)) {
        const existing = await runner.query(
          `SELECT id FROM purchase_orders WHERE po_number = ? LIMIT 1`,
          [raw]
        );
        if (!existing || existing.length === 0) {
          inFlightPurchaseOrders.add(raw);
          return raw;
        }
      }
    }

    const allocated = await getNextPurchaseOrderNumberInternal(runner, opts.lastUsedHint);
    inFlightPurchaseOrders.add(allocated);
    return allocated;
  });
}

// =========================================================================
// 4. PRODUCTION JOBS (Numeric integers, e.g. 3054)
// =========================================================================

export async function allocateNextProductionJobNumber(manager?: EntityManager): Promise<string> {
  return jobMutex.runExclusive(async () => {
    const runner = manager || AppDataSource.manager;
    const result = await runner.query(`
      SELECT MAX(CAST(job_number AS UNSIGNED)) AS maxNum 
      FROM sales_order_item_jobs 
      WHERE job_type = 'Production' 
        AND job_number REGEXP '^[0-9]+$'
    `);
    let maxNum = Number(result[0]?.maxNum || 0);

    for (const inFlight of inFlightJobs.getAll()) {
      const n = parseInt(inFlight, 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }

    let candidate = maxNum + 1;

    for (;;) {
      const candidateStr = String(candidate);
      if (!inFlightJobs.has(candidateStr)) {
        const existing = await runner.query(
          `SELECT id FROM sales_order_item_jobs WHERE job_type = 'Production' AND job_number = ? LIMIT 1`,
          [candidateStr]
        );
        if (!existing || existing.length === 0) {
          inFlightJobs.add(candidateStr);
          return candidateStr;
        }
      }
      candidate++;
    }
  });
}

// =========================================================================
// 5. CONTRACT NUMBERS (CTR-xxxx)
// =========================================================================

export async function allocateNextContractNumber(manager?: EntityManager): Promise<string> {
  return contractMutex.runExclusive(async () => {
    const runner = manager || AppDataSource.manager;
    const rows = await runner.query(`SELECT contractNo FROM contracts`);
    let maxN = 0;
    for (const r of rows) {
      const m = String(r.contractNo || "").match(/\d+/);
      if (m) {
        const n = parseInt(m[0], 10);
        if (n > maxN && n <= 9999999) maxN = n;
      }
    }
    for (const inFlight of inFlightContracts.getAll()) {
      const m = inFlight.match(/\d+/);
      if (m) {
        const n = parseInt(m[0], 10);
        if (n > maxN && n <= 9999999) maxN = n;
      }
    }
    let candidateNum = maxN + 1;
    for (;;) {
      const candidateStr = `CTR-${String(candidateNum).padStart(4, "0")}`;
      if (!inFlightContracts.has(candidateStr)) {
        const existing = await runner.query(
          `SELECT id FROM contracts WHERE contractNo = ? LIMIT 1`,
          [candidateStr]
        );
        if (!existing || existing.length === 0) {
          inFlightContracts.add(candidateStr);
          return candidateStr;
        }
      }
      candidateNum++;
    }
  });
}

// =========================================================================
// 6. QUALITY INSPECTION NUMBERS (QC-YYYY-xxxxx)
// =========================================================================

export async function allocateNextInspectionNumber(opts?: {
  manager?: EntityManager;
  requestedNumber?: string | null;
  isCustom?: boolean;
}): Promise<string> {
  return inspectionMutex.runExclusive(async () => {
    const runner = opts?.manager || AppDataSource.manager;
    const raw = (opts?.requestedNumber || "").trim();
    const currentYear = new Date().getFullYear();

    if (opts?.isCustom || (raw && !raw.startsWith(`QC-${currentYear}-`))) {
      if (raw) {
        const existing = await runner.query(
          `SELECT id FROM quality_inspections WHERE inspectionNumber = ? LIMIT 1`,
          [raw]
        );
        if ((existing && existing.length > 0) || inFlightInspections.has(raw)) {
          const err: any = new Error("Inspection number already exists");
          err.isCustomDuplicate = true;
          throw err;
        }
        inFlightInspections.add(raw);
        return raw;
      }
    }

    const rows = await runner.query(
      `SELECT inspectionNumber FROM quality_inspections WHERE inspectionNumber LIKE ?`,
      [`QC-${currentYear}-%`]
    );

    let maxSeq = 0;
    for (const r of rows) {
      const m = String(r.inspectionNumber || "").match(/QC-\d+-(\d+)/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    for (const inFlight of inFlightInspections.getAll()) {
      const m = inFlight.match(/QC-\d+-(\d+)/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }

    let candidateSeq = maxSeq + 1;
    for (;;) {
      const candidateStr = `QC-${currentYear}-${String(candidateSeq).padStart(5, "0")}`;
      if (!inFlightInspections.has(candidateStr)) {
        const existing = await runner.query(
          `SELECT id FROM quality_inspections WHERE inspectionNumber = ? LIMIT 1`,
          [candidateStr]
        );
        if (!existing || existing.length === 0) {
          inFlightInspections.add(candidateStr);
          return candidateStr;
        }
      }
      candidateSeq++;
    }
  });
}

// =========================================================================
// 7. ITEM / PART CATALOG NUMBERS (IT#xxxx)
// =========================================================================

export async function allocateNextItemId(opts?: {
  manager?: EntityManager;
  requestedNumber?: string | null;
  isCustom?: boolean;
}): Promise<string> {
  return itemMutex.runExclusive(async () => {
    const runner = opts?.manager || AppDataSource.manager;
    const raw = (opts?.requestedNumber || "").trim();

    if (opts?.isCustom || (raw && !/^IT#\d+$/i.test(raw))) {
      if (raw) {
        const existing = await runner.query(
          `SELECT id FROM items WHERE itemId = ? LIMIT 1`,
          [raw]
        );
        if ((existing && existing.length > 0) || inFlightItemIds.has(raw)) {
          const err: any = new Error("Item ID already exists");
          err.isCustomDuplicate = true;
          throw err;
        }
        inFlightItemIds.add(raw);
        return raw;
      }
    }

    const rows = await runner.query(
      `SELECT itemId FROM items WHERE itemId LIKE 'IT#%'`
    );

    let maxNum = 0;
    for (const r of rows) {
      const m = String(r.itemId || "").match(/IT#(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum && n <= 9999999) maxNum = n;
      }
    }
    for (const inFlight of inFlightItemIds.getAll()) {
      const m = inFlight.match(/IT#(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum && n <= 9999999) maxNum = n;
      }
    }

    // Also check max id in items table to avoid collision if id > parsed number
    const maxIdRow = await runner.query(`SELECT MAX(id) as maxId FROM items`);
    const maxId = maxIdRow && maxIdRow[0] && maxIdRow[0].maxId ? parseInt(maxIdRow[0].maxId, 10) : 0;
    if (maxId > maxNum && maxId <= 9999999) {
      maxNum = maxId;
    }

    let candidateNum = maxNum + 1;
    for (;;) {
      const candidateStr = `IT#${String(candidateNum).padStart(4, "0")}`;
      if (!inFlightItemIds.has(candidateStr)) {
        const existing = await runner.query(
          `SELECT id FROM items WHERE itemId = ? LIMIT 1`,
          [candidateStr]
        );
        if (!existing || existing.length === 0) {
          inFlightItemIds.add(candidateStr);
          return candidateStr;
        }
      }
      candidateNum++;
    }
  });
}

// =========================================================================
// 8. GOODS RECEIPT LOT NUMBERS (LOT No. xxxxx)
// =========================================================================

export async function allocateNextLotNumber(opts?: {
  manager?: EntityManager;
  requestedLot?: string | null;
}): Promise<string> {
  return lotMutex.runExclusive(async () => {
    const runner = opts?.manager || AppDataSource.manager;
    const requested = (opts?.requestedLot || "").trim();

    if (requested) {
      inFlightLotNumbers.add(requested);
      return requested;
    }

    const rows = await runner.query(
      `SELECT lot_number AS lotNumber, grn_number AS grnNumber FROM goods_receipts WHERE lot_number LIKE 'LOT No.%' OR grn_number LIKE 'LOT No.%'`
    );
    const usedNumbers = new Set<number>();
    for (const r of rows) {
      const val = r.lotNumber || r.grnNumber || "";
      const match = String(val).match(/^LOT No\. (\d{5,})$/i);
      if (match) {
        const n = parseInt(match[1], 10);
        if (!Number.isNaN(n)) usedNumbers.add(n);
      }
    }
    for (const inFlight of inFlightLotNumbers.getAll()) {
      const match = inFlight.match(/^LOT No\. (\d{5,})$/i);
      if (match) {
        const n = parseInt(match[1], 10);
        if (!Number.isNaN(n)) usedNumbers.add(n);
      }
    }

    let nextN = 1;
    while (usedNumbers.has(nextN)) {
      nextN++;
    }

    const candidate = `LOT No. ${String(nextN).padStart(5, "0")}`;
    inFlightLotNumbers.add(candidate);
    return candidate;
  });
}

// =========================================================================
// 9. GOODS RECEIPT GRN NUMBERS (GRNxxxxx or GRN-poId)
// =========================================================================

export async function allocateNextGrnNumber(opts: {
  poId?: number | null;
  requestedNumber?: string | null;
  manager?: EntityManager;
}): Promise<string> {
  return grnMutex.runExclusive(async () => {
    const runner = opts.manager || AppDataSource.manager;
    const poId = opts.poId;
    let base: string;

    if (opts.requestedNumber != null && String(opts.requestedNumber).trim()) {
      base = String(opts.requestedNumber).trim();
    } else if (poId) {
      const poRows = await runner.query(
        `SELECT po_number FROM purchase_orders WHERE id = ? LIMIT 1`,
        [poId]
      );
      const poNumber = poRows && poRows[0] ? poRows[0].po_number : null;
      if (poNumber) {
        let poClean = String(poNumber).trim();
        if (poClean.toUpperCase().startsWith("PO#")) poClean = poClean.slice(3);
        else if (poClean.toUpperCase().startsWith("PO-")) poClean = poClean.slice(3);
        else if (poClean.toUpperCase().startsWith("PO ")) poClean = poClean.slice(3);
        else if (poClean.toUpperCase().startsWith("PO")) poClean = poClean.slice(2);
        base = `GRN${poClean}`;
      } else {
        base = `GRN-${poId}`;
      }
    } else {
      base = "GRN-NEW";
    }

    let candidate = base;
    let seq = 0;
    for (;;) {
      const inFlightKey = poId ? `${poId}:${candidate}` : candidate;
      if (!inFlightGrnNumbers.has(inFlightKey)) {
        let existing: any[];
        if (poId) {
          existing = await runner.query(
            `SELECT id FROM goods_receipts WHERE po_id = ? AND grn_number = ? LIMIT 1`,
            [poId, candidate]
          );
        } else {
          existing = await runner.query(
            `SELECT id FROM goods_receipts WHERE grn_number = ? LIMIT 1`,
            [candidate]
          );
        }
        if (!existing || existing.length === 0) {
          inFlightGrnNumbers.add(inFlightKey);
          return candidate;
        }
      }
      seq += 1;
      candidate = `${base}-${seq}`;
    }
  });
}

