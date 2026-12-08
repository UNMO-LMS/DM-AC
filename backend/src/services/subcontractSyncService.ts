import { AppDataSource } from "../config/data-source";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { QuotationItem } from "../entity/QuotationItem";
import { healSubcontractJobIfNeeded } from "./healSubcontractJobService";

type LineMatchKey = {
  itemTitle: string;
  itemSubtitle: string | null;
  itemId: number | null;
};

/**
 * SubcontractSyncService
 * Handles bi-directional synchronization of subcontracting state across:
 * QuotationItem <-> SalesOrderItem <-> SalesOrderItemJob
 *
 * Lines are matched by catalog key (title, subtitle, itemId) plus quantity (and price/total tie-break)
 * so duplicate catalog rows on the same order do not collapse to a single SO/QI row.
 */
export class SubcontractSyncService {
  private static normalizeSubtitle(s: string | null | undefined): string | null {
    const t = (s ?? "").trim();
    return t.length ? t : null;
  }

  private static subtitleMatches(dbVal: string | null | undefined, key: string | null): boolean {
    const a = SubcontractSyncService.normalizeSubtitle(dbVal);
    const b = key;
    if (a === null && b === null) return true;
    if (a === null || b === null) return false;
    return a === b;
  }

  private static sameItemId(a: number | null | undefined, b: number | null | undefined): boolean {
    return (a ?? null) === (b ?? null);
  }

  /** SO lines on an order that share the same catalog identity (before qty disambiguation). */
  static async findSalesOrderItemCandidates(soId: number, key: LineMatchKey): Promise<SalesOrderItem[]> {
    const soiRepo = AppDataSource.getRepository(SalesOrderItem);
    const subtitle = SubcontractSyncService.normalizeSubtitle(key.itemSubtitle);
    const rows = await soiRepo.find({
      where: { salesOrder: { id: soId } as any },
    });
    return rows.filter(
      (r) =>
        r.itemTitle === key.itemTitle &&
        SubcontractSyncService.subtitleMatches(r.itemSubtitle, subtitle) &&
        SubcontractSyncService.sameItemId(r.itemId, key.itemId)
    );
  }

  /** Quotation lines that share the same catalog identity (before qty disambiguation). */
  static async findQuotationItemCandidates(quotationId: number, key: LineMatchKey): Promise<QuotationItem[]> {
    const qiRepo = AppDataSource.getRepository(QuotationItem);
    const subtitle = SubcontractSyncService.normalizeSubtitle(key.itemSubtitle);
    const rows = await qiRepo.find({
      where: { quotation: { id: quotationId } as any },
      order: { id: "ASC" },
    });
    return rows.filter(
      (r) =>
        r.item_title === key.itemTitle &&
        SubcontractSyncService.subtitleMatches(r.item_subtitle, subtitle) &&
        SubcontractSyncService.sameItemId(r.itemId, key.itemId)
    );
  }

  /** Pick one SO or quotation row when multiple share the same catalog key. */
  private static pickByQuantityPriceTotal<T extends SalesOrderItem | QuotationItem>(
    candidates: T[],
    quantity: number,
    price?: number,
    total?: number
  ): T | null {
    if (candidates.length === 0) return null;
    const q = Number(quantity);
    const getQty = (c: T) =>
      "quantity" in c && (c as SalesOrderItem).quantity != null
        ? Number((c as SalesOrderItem).quantity)
        : Number((c as QuotationItem).quantity) || 0;
    const getPrice = (c: T) =>
      "price" in c ? Number((c as SalesOrderItem).price ?? (c as QuotationItem).price) || 0 : 0;
    const getTotal = (c: T) =>
      "total" in c ? Number((c as SalesOrderItem).total ?? (c as QuotationItem).total) || 0 : 0;

    let pool = candidates.filter((c) => getQty(c) === q);
    if (pool.length === 0) pool = candidates;
    if (pool.length === 1) return pool[0];

    if (price != null && !Number.isNaN(Number(price))) {
      const p = Number(price);
      const byPrice = pool.filter((c) => Math.abs(getPrice(c) - p) < 0.02);
      if (byPrice.length === 1) return byPrice[0];
      if (byPrice.length > 0) pool = byPrice;
    }
    if (total != null && !Number.isNaN(Number(total))) {
      const t = Number(total);
      const byTotal = pool.filter((c) => Math.abs(getTotal(c) - t) < 0.02);
      if (byTotal.length === 1) return byTotal[0];
      if (byTotal.length > 0) pool = byTotal;
    }
    pool.sort((a, b) => a.id - b.id);
    return pool[0] ?? null;
  }

  /**
   * Sync subcontract state from a Job to other linked entities
   */
  static async syncFromJob(jobId: number, isSubcontracted: boolean, vendorId: number | null): Promise<void> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const soiRepo = AppDataSource.getRepository(SalesOrderItem);

    try {
      const job = await jobRepo.findOne({
        where: { id: Number(jobId) },
        relations: ["item", "item.salesOrder", "item.salesOrder.quotation"],
      });

      if (!job || !job.item) {
        console.warn(`[SubcontractSync] Job ${jobId} not found or not linked to an item.`);
        return;
      }

      const soi = await soiRepo.findOne({ where: { id: job.item.id } });
      if (soi) {
        if (soi.is_subcontracted !== isSubcontracted || soi.vendor_id !== vendorId) {
          soi.is_subcontracted = isSubcontracted;
          soi.vendor_id = vendorId;
          await soiRepo.save(soi);
          console.log(`[SubcontractSync] Updated SalesOrderItem ${soi.id} from Job ${jobId}`);
        }
      }

      const item = job.item;
      if (item.salesOrder?.quotation) {
        await this.syncToQuotation(
          item.quotation_item_id ?? null,
          item.salesOrder.quotation.id,
          item.itemTitle,
          SubcontractSyncService.normalizeSubtitle(item.itemSubtitle),
          isSubcontracted,
          vendorId,
          item.itemId,
          Number(item.quantity) || 0,
          Number(item.price),
          Number(item.total)
        );
      }
    } catch (err) {
      console.error(`[SubcontractSync] Error syncing from Job ${jobId}:`, err);
    }
  }

  /**
   * Sync subcontract state from a SalesOrderItem to other linked entities (Jobs and Quotations)
   */
  static async syncFromSalesOrderItem(soiId: number, isSubcontracted: boolean, vendorId: number | null): Promise<void> {
    const soiRepo = AppDataSource.getRepository(SalesOrderItem);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    try {
      const soi = await soiRepo.findOne({
        where: { id: Number(soiId) },
        relations: ["salesOrder", "salesOrder.quotation"],
      });

      if (!soi) {
        console.warn(`[SubcontractSync] SalesOrderItem ${soiId} not found.`);
        return;
      }

        const jobs = await jobRepo.find({ where: { item: { id: soi.id } } });
        for (const job of jobs) {
          try {
            if (isSubcontracted) {
              await healSubcontractJobIfNeeded(job);
            } else if (job.is_fully_subcontracted !== isSubcontracted || job.vendor_id !== vendorId) {
              job.is_fully_subcontracted = isSubcontracted;
              job.vendor_id = vendorId;
              await jobRepo.save(job);
              console.log(`[SubcontractSync] Updated Job ${job.id} from SalesOrderItem ${soiId}`);
            }
          } catch (healErr) {
            console.warn(`[SubcontractSync] Heal failed for job ${job.id}:`, healErr);
          }
        }

      if (soi.salesOrder?.quotation) {
        await this.syncToQuotation(
          soi.quotation_item_id ?? null,
          soi.salesOrder.quotation.id,
          soi.itemTitle,
          SubcontractSyncService.normalizeSubtitle(soi.itemSubtitle),
          isSubcontracted,
          vendorId,
          soi.itemId,
          Number(soi.quantity) || 0,
          Number(soi.price),
          Number(soi.total)
        );
      }
    } catch (err) {
      console.error(`[SubcontractSync] Error syncing from SalesOrderItem ${soiId}:`, err);
    }
  }

  /**
   * Sync subcontract state from a QuotationItem to other linked entities (SO Items and Jobs)
   */
  static async syncFromQuotationItem(qiId: number, isSubcontracted: boolean, vendorId: number | null): Promise<void> {
    const qiRepo = AppDataSource.getRepository(QuotationItem);
    const soiRepo = AppDataSource.getRepository(SalesOrderItem);
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);

    try {
      const qi = await qiRepo.findOne({
        where: { id: Number(qiId) },
        relations: ["quotation", "quotation.salesOrder"],
      });

      if (!qi || !qi.quotation?.salesOrder) {
        return;
      }

      const soId = qi.quotation.salesOrder.id;
      let soi: SalesOrderItem | null = await soiRepo.findOne({
        where: { salesOrder: { id: soId } as any, quotation_item_id: qi.id },
      });
      if (!soi) {
        const candidates = await SubcontractSyncService.findSalesOrderItemCandidates(soId, {
          itemTitle: qi.item_title,
          itemSubtitle: SubcontractSyncService.normalizeSubtitle(qi.item_subtitle),
          itemId: qi.itemId,
        });
        soi = SubcontractSyncService.pickByQuantityPriceTotal(
          candidates,
          Number(qi.quantity) || 0,
          Number(qi.price),
          Number(qi.total)
        );
      }

      if (!soi) {
        console.warn(`[SubcontractSync] No matching SalesOrderItem for QuotationItem ${qiId} on SO ${soId}`);
        return;
      }

      if (soi.is_subcontracted !== isSubcontracted || soi.vendor_id !== vendorId) {
        soi.is_subcontracted = isSubcontracted;
        soi.vendor_id = vendorId;
        await soiRepo.save(soi);
        console.log(`[SubcontractSync] Updated SalesOrderItem ${soi.id} from QuotationItem ${qiId}`);

        const jobs = await jobRepo.find({ where: { item: { id: soi.id } }, relations: ["item"] });
        for (const job of jobs) {
          try {
            if (isSubcontracted) {
              job.item = soi;
              await healSubcontractJobIfNeeded(job);
            } else if (job.is_fully_subcontracted !== isSubcontracted || job.vendor_id !== vendorId) {
              job.is_fully_subcontracted = isSubcontracted;
              job.vendor_id = vendorId;
              await jobRepo.save(job);
              console.log(`[SubcontractSync] Updated Job ${job.id} from SalesOrderItem ${soi.id} (via QI sync)`);
            }
          } catch (healErr) {
            console.warn(`[SubcontractSync] Heal failed for job ${job.id}:`, healErr);
          }
        }
      }
    } catch (err) {
      console.error(`[SubcontractSync] Error syncing from QuotationItem ${qiId}:`, err);
    }
  }

  /**
   * Sync states TO the matching quotation line
   */
  private static async syncToQuotation(
    quotationItemId: number | null | undefined,
    quotationId: number,
    title: string,
    subtitle: string | null,
    isSubcontracted: boolean,
    vendorId: number | null,
    itemId: number | null,
    quantity: number,
    price?: number,
    total?: number
  ): Promise<void> {
    const qiRepo = AppDataSource.getRepository(QuotationItem);
    let qi: QuotationItem | null = null;
    if (quotationItemId) {
      const linked = await qiRepo.findOne({
        where: { id: Number(quotationItemId) },
        relations: ["quotation"],
      });
      if (linked?.quotation?.id === quotationId) {
        qi = linked;
      }
    }
    if (!qi) {
      const candidates = await SubcontractSyncService.findQuotationItemCandidates(quotationId, {
        itemTitle: title,
        itemSubtitle: subtitle,
        itemId,
      });
      qi = SubcontractSyncService.pickByQuantityPriceTotal(candidates, quantity, price, total);
    }

    if (!qi) {
      console.warn(
        `[SubcontractSync] No matching QuotationItem for syncToQuotation quotation ${quotationId} title="${title}" qty=${quantity}`
      );
      return;
    }

    if (qi.is_subcontracted !== isSubcontracted || qi.vendor_id !== vendorId) {
      qi.is_subcontracted = isSubcontracted;
      qi.vendor_id = vendorId;
      await qiRepo.save(qi);
      console.log(`[SubcontractSync] Updated QuotationItem ${qi.id} in Quotation ${quotationId}`);
    }
  }
}
