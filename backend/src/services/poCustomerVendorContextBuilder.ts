import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrder } from "../entity/SalesOrder";
import { Vendor } from "../entity/Vendor";
import { findBestFuzzyNameMatch, findTopFuzzyNameMatches } from "./aiFuzzyNameMatch";
import type { CustomerSearchFilters } from "./customerFilterIntelligence";

export type CustomerNameResolveResult =
  | { kind: "single"; customer: Customer }
  | { kind: "ambiguous"; matches: Customer[]; query: string }
  | { kind: "suggestions"; suggestions: Customer[]; query: string }
  | { kind: "none"; query: string };

export type VendorNameResolveResult =
  | { kind: "single"; vendor: Vendor }
  | { kind: "ambiguous"; matches: Vendor[]; query: string }
  | { kind: "suggestions"; suggestions: Vendor[]; query: string }
  | { kind: "none"; query: string };

const OPEN_PO_STATUSES = ["draft", "sent", "open", "pending", "approved", "ordered"];

function formatMoney(amount: number | string | null | undefined): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "not specified";
  return `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "not specified";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-GB", { month: "short", day: "numeric", year: "numeric" });
}

export function normalizePORef(raw: string): string {
  const v = raw.trim();
  if (v.startsWith("PO#")) return v;
  if (v.startsWith("PO-")) return `PO#${v.slice(3)}`;
  if (/^PO\s*\d/i.test(v)) return v.replace(/^PO\s*/i, "PO#");
  const digits = v.replace(/\D/g, "");
  if (!digits) return v;
  return `PO#${digits.padStart(5, "0")}`;
}

export class PoCustomerVendorDataService {
  static async getPurchaseOrderByNumber(ref: string) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(PurchaseOrder);
    const normalized = normalizePORef(ref);

    const exact = await repo.findOne({
      where: { poNumber: normalized },
      relations: ["vendor", "items", "comments", "attachments", "salesOrder"],
    });
    if (exact) return exact;

    const alt = normalized.startsWith("PO#")
      ? normalized.replace("PO#", "PO-")
      : normalized.replace("PO-", "PO#");
    if (alt !== normalized) {
      const altMatch = await repo.findOne({
        where: { poNumber: alt },
        relations: ["vendor", "items", "comments", "attachments", "salesOrder"],
      });
      if (altMatch) return altMatch;
    }

    const digits = ref.replace(/\D/g, "");
    if (!digits) return null;

    return repo
      .createQueryBuilder("po")
      .leftJoinAndSelect("po.vendor", "vendor")
      .leftJoinAndSelect("po.items", "items")
      .leftJoinAndSelect("po.comments", "comments")
      .leftJoinAndSelect("po.attachments", "attachments")
      .leftJoinAndSelect("po.salesOrder", "salesOrder")
      .where("po.po_number LIKE :pat", { pat: `%${digits}%` })
      .orderBy("po.id", "DESC")
      .getOne();
  }

  static async getOpenPurchaseOrders() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(PurchaseOrder);
    return repo
      .createQueryBuilder("po")
      .leftJoinAndSelect("po.vendor", "vendor")
      .where("LOWER(po.status) IN (:...statuses)", {
        statuses: OPEN_PO_STATUSES,
      })
      .orderBy("po.createdDate", "DESC")
      .getMany();
  }

  static async getReceivedPurchaseOrders() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(PurchaseOrder);
    return repo
      .createQueryBuilder("po")
      .leftJoinAndSelect("po.vendor", "vendor")
      .where("LOWER(po.status) = :status OR LOWER(po.receivingStatus) = :status", {
        status: "received",
      })
      .orderBy("po.createdDate", "DESC")
      .getMany();
  }

  static async getPurchaseOrdersByVendor(vendorName: string) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(PurchaseOrder);
    return repo
      .createQueryBuilder("po")
      .leftJoinAndSelect("po.vendor", "vendor")
      .where("vendor.vendorName LIKE :name OR vendor.vendorCode LIKE :name", {
        name: `%${vendorName}%`,
      })
      .orderBy("po.createdDate", "DESC")
      .getMany();
  }

  static async getPurchaseOrderSummary() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(PurchaseOrder);
    return repo
      .createQueryBuilder("po")
      .select("po.status", "status")
      .addSelect("COUNT(*)", "count")
      .groupBy("po.status")
      .getRawMany();
  }

  static async getCustomerByCode(code: string) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(Customer);
    return repo.findOne({
      where: { customerCode: code },
      relations: ["comments"],
    });
  }

  static async listAllCustomers(limit = 50, offset = 0) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    return repo
      .createQueryBuilder("c")
      .orderBy("c.customerName", "ASC")
      .skip(Math.max(0, offset))
      .take(limit)
      .getMany();
  }

  static async countCustomers(opts?: {
    activeOnly?: boolean;
    status?: string | null;
  }) {
    if (!AppDataSource.isInitialized) return 0;
    const repo = AppDataSource.getRepository(Customer);
    const status =
      opts?.status ||
      (opts?.activeOnly ? "Active" : null);
    if (status) {
      return repo
        .createQueryBuilder("c")
        .where("LOWER(TRIM(c.status)) = LOWER(:status)", { status: status.trim() })
        .getCount();
    }
    return repo.count();
  }

  static async countVendors() {
    if (!AppDataSource.isInitialized) return 0;
    const repo = AppDataSource.getRepository(Vendor);
    return repo.count();
  }

  static async searchCustomers(term: string, limit = 10, offset = 0) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    return repo
      .createQueryBuilder("c")
      .where(
        "c.customerName LIKE :t OR c.customerCode LIKE :t OR c.company LIKE :t OR c.emailAddress LIKE :t OR c.phoneNo LIKE :t OR c.customerTier LIKE :t OR c.industry LIKE :t OR c.status LIKE :t OR c.paymentTerms LIKE :t OR c.shippingMethod LIKE :t OR c.address LIKE :t OR c.billingAddress LIKE :t OR c.shippingAddress LIKE :t OR c.notes LIKE :t OR c.currencyCode LIKE :t",
        { t: `%${term}%` }
      )
      .orderBy("c.customerName", "ASC")
      .skip(Math.max(0, offset))
      .take(limit)
      .getMany();
  }

  static async countCustomersMatching(term: string) {
    if (!AppDataSource.isInitialized) return 0;
    const repo = AppDataSource.getRepository(Customer);
    return repo
      .createQueryBuilder("c")
      .where(
        "c.customerName LIKE :t OR c.customerCode LIKE :t OR c.company LIKE :t OR c.emailAddress LIKE :t OR c.phoneNo LIKE :t OR c.customerTier LIKE :t OR c.industry LIKE :t OR c.status LIKE :t OR c.paymentTerms LIKE :t OR c.shippingMethod LIKE :t OR c.address LIKE :t OR c.billingAddress LIKE :t OR c.shippingAddress LIKE :t OR c.notes LIKE :t OR c.currencyCode LIKE :t",
        { t: `%${term}%` }
      )
      .getCount();
  }

  /** Load a wider candidate pool for fuzzy name matching. */
  static async listCustomerNameCandidates(limit = 500) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    return repo
      .createQueryBuilder("c")
      .select(["c.id", "c.customerName", "c.company", "c.customerCode"])
      .orderBy("c.customerName", "ASC")
      .take(limit)
      .getMany();
  }

  static async hydrateCustomer(id: number): Promise<Customer | null> {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(Customer);
    return repo.findOne({ where: { id }, relations: ["comments"] });
  }

  static async hydrateCustomers(ids: number[]): Promise<Customer[]> {
    if (!AppDataSource.isInitialized || !ids.length) return [];
    const repo = AppDataSource.getRepository(Customer);
    const rows = await repo
      .createQueryBuilder("c")
      .leftJoinAndSelect("c.comments", "comments")
      .where("c.id IN (:...ids)", { ids })
      .getMany();
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ids.map((id) => byId.get(id)).filter(Boolean) as Customer[];
  }

  /**
   * Resolve a customer by name with duplicate-aware disambiguation.
   * Never silently picks among equally strong matches.
   */
  static async resolveCustomerByName(name: string): Promise<CustomerNameResolveResult> {
    const query = String(name || "").trim();
    if (!query) return { kind: "none", query };

    const needle = query.toLowerCase();

    if (AppDataSource.isInitialized) {
      const repo = AppDataSource.getRepository(Customer);

      // 1. Direct DB Query: Exact match on customerName, company, or customerCode (case-insensitive)
      const exactDb = await repo
        .createQueryBuilder("c")
        .where("LOWER(c.customerName) = :needle OR LOWER(c.company) = :needle OR LOWER(c.customerCode) = :needle", { needle })
        .getMany();

      if (exactDb.length === 1) {
        const customer = await this.hydrateCustomer(exactDb[0].id);
        return customer ? { kind: "single", customer } : { kind: "none", query };
      }
      if (exactDb.length > 1) {
        const matches = await this.hydrateCustomers(exactDb.map((c) => c.id));
        return { kind: "ambiguous", matches, query };
      }

      // 2. Direct DB Query: Substring / LIKE match on customerName, company, or customerCode
      const substringDb = await repo
        .createQueryBuilder("c")
        .where("LOWER(c.customerName) LIKE :term OR LOWER(c.company) LIKE :term OR LOWER(c.customerCode) LIKE :term", {
          term: `%${needle}%`,
        })
        .getMany();

      if (substringDb.length === 1) {
        const customer = await this.hydrateCustomer(substringDb[0].id);
        return customer ? { kind: "single", customer } : { kind: "none", query };
      }
      if (substringDb.length > 1) {
        const matches = await this.hydrateCustomers(substringDb.map((c) => c.id));
        return { kind: "ambiguous", matches, query };
      }
    }

    const candidates = await this.listCustomerNameCandidates();

    // Strong fuzzy hits (≥ 0.72), tied within 0.03 of the best score
    const top = findTopFuzzyNameMatches(
      query,
      candidates,
      (c) => [c.customerName, c.company],
      0.72,
      0.03
    );
    if (top.length === 1) {
      const customer = await this.hydrateCustomer(top[0].item.id);
      return customer ? { kind: "single", customer } : { kind: "none", query };
    }
    if (top.length > 1) {
      const matches = await this.hydrateCustomers(top.map((t) => t.item.id));
      return { kind: "ambiguous", matches, query };
    }

    // Below threshold: offer close suggestions if any are near
    const near = findTopFuzzyNameMatches(
      query,
      candidates,
      (c) => [c.customerName, c.company],
      0.55,
      0.08
    ).slice(0, 5);
    if (near.length) {
      const suggestions = await this.hydrateCustomers(near.map((t) => t.item.id));
      return { kind: "suggestions", suggestions, query };
    }

    return { kind: "none", query };
  }

  static async resolveCustomerByEmail(email: string): Promise<CustomerNameResolveResult> {
    const query = String(email || "").trim();
    if (!query || !AppDataSource.isInitialized) return { kind: "none", query };

    const repo = AppDataSource.getRepository(Customer);
    const matches = await repo
      .createQueryBuilder("c")
      .where("LOWER(c.emailAddress) LIKE :email", { email: `%${query.toLowerCase()}%` })
      .getMany();

    if (matches.length === 1) {
      const customer = await this.hydrateCustomer(matches[0].id);
      return customer ? { kind: "single", customer } : { kind: "none", query };
    }
    if (matches.length > 1) {
      const hydrated = await this.hydrateCustomers(matches.map((c) => c.id));
      return { kind: "ambiguous", matches: hydrated, query };
    }
    return { kind: "none", query };
  }

  static async resolveCustomerByPhone(phone: string): Promise<CustomerNameResolveResult> {
    const query = String(phone || "").trim();
    if (!query || !AppDataSource.isInitialized) return { kind: "none", query };

    const cleanDigits = query.replace(/\D/g, "");
    const repo = AppDataSource.getRepository(Customer);
    const candidates = await repo.find();
    const matches = candidates.filter((c) => {
      if (!c.phoneNo) return false;
      const digits = c.phoneNo.replace(/\D/g, "");
      return cleanDigits.length >= 5 && (digits.includes(cleanDigits) || cleanDigits.includes(digits));
    });

    if (matches.length === 1) {
      const customer = await this.hydrateCustomer(matches[0].id);
      return customer ? { kind: "single", customer } : { kind: "none", query };
    }
    if (matches.length > 1) {
      const hydrated = await this.hydrateCustomers(matches.map((c) => c.id));
      return { kind: "ambiguous", matches: hydrated, query };
    }
    return { kind: "none", query };
  }

  static async getVendorByEmail(email: string): Promise<Vendor | null> {
    if (!email || !AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(Vendor);
    return repo
      .createQueryBuilder("v")
      .where("LOWER(v.emailAddress) LIKE :email", { email: `%${email.toLowerCase()}%` })
      .getOne();
  }

  /** @deprecated Prefer resolveCustomerByName — this silently picks one match. */
  static async getCustomerByName(name: string) {
    const resolved = await this.resolveCustomerByName(name);
    return resolved.kind === "single" ? resolved.customer : null;
  }

  static async getSalesOrdersForCustomer(customerName: string, limit = 10) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    return repo
      .createQueryBuilder("so")
      .where("so.customer_name LIKE :name", { name: `%${customerName}%` })
      .orderBy("so.createdAt", "DESC")
      .take(limit)
      .getMany();
  }

  static async getVendorByCode(code: string) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(Vendor);
    return repo.findOne({ where: { vendorCode: code } });
  }

  static async listAllVendors(limit = 50, offset = 0) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Vendor);
    return repo
      .createQueryBuilder("v")
      .orderBy("v.vendorName", "ASC")
      .skip(Math.max(0, offset))
      .take(limit)
      .getMany();
  }

  static async searchVendors(term: string, limit = 10, offset = 0) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Vendor);
    return repo
      .createQueryBuilder("v")
      .where(
        "v.vendorName LIKE :t OR v.vendorCode LIKE :t OR v.emailAddress LIKE :t OR v.phoneNo LIKE :t OR v.pointOfContact LIKE :t OR v.speciality LIKE :t OR v.status LIKE :t OR v.paymentTerms LIKE :t OR v.shippingMethod LIKE :t OR v.address LIKE :t OR v.billingAddress LIKE :t OR v.shippingAddress LIKE :t OR v.notes LIKE :t OR v.tags LIKE :t",
        { t: `%${term}%` }
      )
      .orderBy("v.vendorName", "ASC")
      .skip(Math.max(0, offset))
      .take(limit)
      .getMany();
  }

  static async countVendorsMatching(term: string) {
    if (!AppDataSource.isInitialized) return 0;
    const repo = AppDataSource.getRepository(Vendor);
    return repo
      .createQueryBuilder("v")
      .where(
        "v.vendorName LIKE :t OR v.vendorCode LIKE :t OR v.emailAddress LIKE :t OR v.phoneNo LIKE :t OR v.pointOfContact LIKE :t OR v.speciality LIKE :t OR v.status LIKE :t OR v.paymentTerms LIKE :t OR v.shippingMethod LIKE :t OR v.address LIKE :t OR v.billingAddress LIKE :t OR v.shippingAddress LIKE :t OR v.notes LIKE :t OR v.tags LIKE :t",
        { t: `%${term}%` }
      )
      .getCount();
  }

  static async resolveVendorByName(name: string): Promise<VendorNameResolveResult> {
    const query = String(name || "").trim();
    if (!query || !AppDataSource.isInitialized) return { kind: "none", query };

    const repo = AppDataSource.getRepository(Vendor);
    const sqlMatches = await repo
      .createQueryBuilder("v")
      .where("LOWER(v.vendorName) LIKE :term OR LOWER(v.vendorCode) = :exactCode", {
        term: `%${query.toLowerCase()}%`,
        exactCode: query.toLowerCase(),
      })
      .orderBy("v.vendorName", "ASC")
      .getMany();

    if (sqlMatches.length === 1) {
      return { kind: "single", vendor: sqlMatches[0] };
    }
    if (sqlMatches.length > 1) {
      const exact = sqlMatches.filter((v) => v.vendorName.toLowerCase() === query.toLowerCase());
      if (exact.length === 1) {
        return { kind: "single", vendor: exact[0] };
      }
      return { kind: "ambiguous", matches: sqlMatches, query };
    }

    const candidates = await repo.find();
    const top = findTopFuzzyNameMatches(
      query,
      candidates,
      (v) => [v.vendorName],
      0.72,
      0.03
    );
    if (top.length === 1) {
      return { kind: "single", vendor: top[0].item };
    }
    if (top.length > 1) {
      return { kind: "ambiguous", matches: top.map((t) => t.item), query };
    }

    const near = findTopFuzzyNameMatches(
      query,
      candidates,
      (v) => [v.vendorName],
      0.55,
      0.08
    ).slice(0, 5);
    if (near.length) {
      return { kind: "suggestions", suggestions: near.map((t) => t.item), query };
    }

    return { kind: "none", query };
  }

  static async resolveVendorByEmail(email: string): Promise<VendorNameResolveResult> {
    const query = String(email || "").trim();
    if (!query || !AppDataSource.isInitialized) return { kind: "none", query };

    const repo = AppDataSource.getRepository(Vendor);
    const matches = await repo
      .createQueryBuilder("v")
      .where("LOWER(v.emailAddress) LIKE :email", { email: `%${query.toLowerCase()}%` })
      .getMany();

    if (matches.length === 1) {
      return { kind: "single", vendor: matches[0] };
    }
    if (matches.length > 1) {
      return { kind: "ambiguous", matches, query };
    }
    return { kind: "none", query };
  }

  static async resolveVendorByPhone(phone: string): Promise<VendorNameResolveResult> {
    const query = String(phone || "").trim();
    if (!query || !AppDataSource.isInitialized) return { kind: "none", query };

    const cleanDigits = query.replace(/\D/g, "");
    const repo = AppDataSource.getRepository(Vendor);
    const candidates = await repo.find();
    const matches = candidates.filter((v) => {
      if (!v.phoneNo) return false;
      const digits = v.phoneNo.replace(/\D/g, "");
      return cleanDigits.length >= 5 && (digits.includes(cleanDigits) || cleanDigits.includes(digits));
    });

    if (matches.length === 1) {
      return { kind: "single", vendor: matches[0] };
    }
    if (matches.length > 1) {
      return { kind: "ambiguous", matches, query };
    }
    return { kind: "none", query };
  }

  static async getCustomerPurchasingSummary(customer: Customer) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(SalesOrder);
    const orders = await repo
      .createQueryBuilder("so")
      .where("so.customer_id = :cid OR LOWER(so.customer_name) = :cname", {
        cid: customer.id,
        cname: customer.customerName.toLowerCase(),
      })
      .getMany();

    const totalOrders = orders.length;
    const totalSpend = orders.reduce((sum, so) => sum + Number(so.total_amount || 0), 0);
    const completedOrders = orders.filter((so) => /completed|shipped|closed|delivered/i.test(so.status || ""));
    const completedSpend = completedOrders.reduce((sum, so) => sum + Number(so.total_amount || 0), 0);
    const pendingOrders = orders.filter((so) => !/completed|shipped|closed|delivered|cancelled/i.test(so.status || ""));
    const pendingSpend = pendingOrders.reduce((sum, so) => sum + Number(so.total_amount || 0), 0);

    return {
      totalOrders,
      totalSpend,
      completedCount: completedOrders.length,
      completedSpend,
      pendingCount: pendingOrders.length,
      pendingSpend,
      currency: customer.currencyCode || "£",
    };
  }

  static async getVendorPurchasingSummary(vendor: Vendor) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(PurchaseOrder);
    const pos = await repo
      .createQueryBuilder("po")
      .where("po.vendor_id = :vid", { vid: vendor.id })
      .getMany();

    const totalPOs = pos.length;
    const totalSpend = pos.reduce((sum, po) => sum + this.calcPoLineTotal(po), 0);
    const receivedPOs = pos.filter((po) => /received|completed|closed/i.test(po.receivingStatus || po.status || ""));
    const receivedSpend = receivedPOs.reduce((sum, po) => sum + this.calcPoLineTotal(po), 0);
    const openPOs = pos.filter((po) => !/received|completed|closed|cancelled/i.test(po.receivingStatus || po.status || ""));
    const openSpend = openPOs.reduce((sum, po) => sum + this.calcPoLineTotal(po), 0);

    return {
      totalPOs,
      totalSpend,
      receivedCount: receivedPOs.length,
      receivedSpend,
      openCount: openPOs.length,
      openSpend,
    };
  }

  static calcPoLineTotal(po: PurchaseOrder): number {
    const items = po.items || [];
    const subtotal = items.reduce((sum, i) => sum + Number(i.subtotal || 0), 0);
    const discount = Number(po.discount || 0);
    const tax = po.includeTax ? Number(po.tax || 0) : 0;
    return subtotal - discount + tax;
  }

  static async getTopCustomersBySpend(limit = 5) {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{ customerCode: string; customerName: string; totalSpend: string; orderCount: string; currency: string }> =
      await AppDataSource.query(
        `SELECT c.customerCode, c.customerName,
                COALESCE(SUM(so.total_amount), 0) AS totalSpend,
                COUNT(so.id) AS orderCount,
                COALESCE(c.currencyCode, '£') AS currency
           FROM customers c
           LEFT JOIN sales_orders so ON so.customer_id = c.id
          GROUP BY c.id, c.customerCode, c.customerName, c.currencyCode
          ORDER BY totalSpend DESC
          LIMIT ?`,
        [limit]
      );
    return rows;
  }

  static async getTopVendorsBySpend(limit = 5) {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{ vendorCode: string; vendorName: string; totalSpend: string; poCount: string }> =
      await AppDataSource.query(
        `SELECT v.vendorCode, v.vendorName,
                COALESCE(SUM(poi.subtotal), 0) AS totalSpend,
                COUNT(DISTINCT po.id) AS poCount
           FROM vendors v
           LEFT JOIN purchase_orders po ON po.vendor_id = v.id
           LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
          GROUP BY v.id, v.vendorCode, v.vendorName
          ORDER BY totalSpend DESC
          LIMIT ?`,
        [limit]
      );
    return rows;
  }

  static async getCustomerCreditUtilization() {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{
      customerCode: string;
      customerName: string;
      creditLimit: string;
      currency: string;
      totalSpend: string;
      pendingSpend: string;
      orderCount: string;
    }> = await AppDataSource.query(
      `SELECT c.customerCode, c.customerName,
              c.creditLimit,
              COALESCE(c.currencyCode, '£') AS currency,
              COALESCE(SUM(so.total_amount), 0) AS totalSpend,
              COALESCE(SUM(CASE WHEN so.status NOT IN ('completed', 'shipped', 'closed', 'cancelled') THEN so.total_amount ELSE 0 END), 0) AS pendingSpend,
              COUNT(so.id) AS orderCount
         FROM customers c
         LEFT JOIN sales_orders so ON so.customer_id = c.id
        WHERE c.creditLimit IS NOT NULL AND c.creditLimit > 0
        GROUP BY c.id, c.customerCode, c.customerName, c.creditLimit, c.currencyCode
        ORDER BY (COALESCE(SUM(so.total_amount), 0) / c.creditLimit) DESC`
    );

    return rows.map((r) => {
      const limit = Number(r.creditLimit || 0);
      const used = Number(r.pendingSpend || 0);
      const percent = limit > 0 ? Math.round((used / limit) * 100) : 0;
      const remaining = Math.max(0, limit - used);
      return {
        customerCode: r.customerCode,
        customerName: r.customerName,
        currency: r.currency,
        creditLimit: limit,
        usedCredit: used,
        remainingCredit: remaining,
        utilizationPercent: percent,
        isOverLimit: used > limit,
        orderCount: Number(r.orderCount || 0),
      };
    });
  }

  static async getCustomerTierAnalytics() {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{
      tier: string;
      customerCount: string;
      orderCount: string;
      totalRevenue: string;
      avgOrderValue: string;
    }> = await AppDataSource.query(
      `SELECT COALESCE(NULLIF(TRIM(c.customerTier), ''), 'Standard / Unassigned') AS tier,
              COUNT(DISTINCT c.id) AS customerCount,
              COUNT(so.id) AS orderCount,
              COALESCE(SUM(so.total_amount), 0) AS totalRevenue,
              COALESCE(AVG(so.total_amount), 0) AS avgOrderValue
         FROM customers c
         LEFT JOIN sales_orders so ON so.customer_id = c.id
        GROUP BY COALESCE(NULLIF(TRIM(c.customerTier), ''), 'Standard / Unassigned')
        ORDER BY totalRevenue DESC`
    );

    return rows.map((r) => ({
      tier: r.tier,
      customerCount: Number(r.customerCount || 0),
      orderCount: Number(r.orderCount || 0),
      totalRevenue: Number(r.totalRevenue || 0),
      avgOrderValue: Number(r.avgOrderValue || 0),
    }));
  }

  static async getVendorLeadTimeAnalytics(specialityFilter?: string) {
    if (!AppDataSource.isInitialized) return [];
    let query = `
      SELECT COALESCE(NULLIF(TRIM(v.speciality), ''), 'General / Unassigned') AS speciality,
             COUNT(v.id) AS vendorCount,
             AVG(v.lead_time_days) AS avgLeadTime,
             MIN(v.lead_time_days) AS minLeadTime,
             MAX(v.lead_time_days) AS maxLeadTime
        FROM vendors v
       WHERE v.lead_time_days IS NOT NULL AND v.lead_time_days > 0
    `;
    const params: any[] = [];
    if (specialityFilter) {
      query += ` AND LOWER(v.speciality) LIKE ?`;
      params.push(`%${specialityFilter.toLowerCase()}%`);
    }
    query += ` GROUP BY COALESCE(NULLIF(TRIM(v.speciality), ''), 'General / Unassigned') ORDER BY avgLeadTime ASC`;

    const rows: Array<{
      speciality: string;
      vendorCount: string;
      avgLeadTime: string;
      minLeadTime: string;
      maxLeadTime: string;
    }> = await AppDataSource.query(query, params);

    return rows.map((r) => ({
      speciality: r.speciality,
      vendorCount: Number(r.vendorCount || 0),
      avgLeadTime: Math.round(Number(r.avgLeadTime || 0)),
      minLeadTime: Number(r.minLeadTime || 0),
      maxLeadTime: Number(r.maxLeadTime || 0),
    }));
  }

  static async getVendorFulfillmentAnalytics() {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{
      vendorCode: string;
      vendorName: string;
      totalPOs: string;
      openPOs: string;
      receivedPOs: string;
      totalSpend: string;
    }> = await AppDataSource.query(
      `SELECT v.vendorCode, v.vendorName,
              COUNT(DISTINCT po.id) AS totalPOs,
              COUNT(DISTINCT CASE WHEN po.status NOT IN ('received', 'completed', 'cancelled') THEN po.id END) AS openPOs,
              COUNT(DISTINCT CASE WHEN po.status IN ('received', 'completed') THEN po.id END) AS receivedPOs,
              COALESCE(SUM(poi.subtotal), 0) AS totalSpend
         FROM vendors v
         LEFT JOIN purchase_orders po ON po.vendor_id = v.id
         LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
        GROUP BY v.id, v.vendorCode, v.vendorName
        HAVING COUNT(DISTINCT po.id) > 0
        ORDER BY openPOs DESC, totalSpend DESC`
    );

    return rows.map((r) => ({
      vendorCode: r.vendorCode,
      vendorName: r.vendorName,
      totalPOs: Number(r.totalPOs || 0),
      openPOs: Number(r.openPOs || 0),
      receivedPOs: Number(r.receivedPOs || 0),
      totalSpend: Number(r.totalSpend || 0),
    }));
  }

  static applyCustomerSearchFilters(
    qb: ReturnType<ReturnType<typeof AppDataSource.getRepository<Customer>>["createQueryBuilder"]>,
    filters: CustomerSearchFilters,
    alias = "c"
  ) {
    const empty = (col: string) =>
      `(${col} IS NULL OR TRIM(${col}) = '' OR LOWER(TRIM(${col})) IN ('not specified', 'n/a', '-'))`;

    if (filters.status) {
      qb.andWhere(`LOWER(TRIM(${alias}.status)) = LOWER(:status)`, {
        status: filters.status.trim(),
      });
    }
    if (filters.nameContains) {
      qb.andWhere(`LOWER(${alias}.customerName) LIKE LOWER(:nameContains)`, {
        nameContains: `%${filters.nameContains}%`,
      });
    }
    if (filters.nameStartsWith) {
      qb.andWhere(`UPPER(${alias}.customerName) LIKE :nameStart`, {
        nameStart: `${filters.nameStartsWith.toUpperCase()}%`,
      });
    }
    if (filters.phone) {
      const digits = filters.phone.replace(/\D/g, "");
      qb.andWhere(
        `REPLACE(REPLACE(REPLACE(REPLACE(${alias}.phoneNo, ' ', ''), '-', ''), '(', ''), ')', '') LIKE :phoneDigits`,
        { phoneDigits: `%${digits}%` }
      );
    }
    if (filters.phoneStartsWith) {
      qb.andWhere(`${alias}.phoneNo LIKE :phoneStart`, {
        phoneStart: `${filters.phoneStartsWith}%`,
      });
    }
    if (filters.email) {
      qb.andWhere(`LOWER(${alias}.emailAddress) = LOWER(:email)`, { email: filters.email });
    }
    if (filters.emailContains) {
      qb.andWhere(`LOWER(${alias}.emailAddress) LIKE LOWER(:emailContains)`, {
        emailContains: `%${filters.emailContains}%`,
      });
    }
    if (filters.emailDomain) {
      qb.andWhere(`LOWER(${alias}.emailAddress) LIKE LOWER(:emailDomain)`, {
        emailDomain: `%@${filters.emailDomain}%`,
      });
    }
    if (filters.missingEmail) {
      qb.andWhere(empty(`${alias}.emailAddress`));
    }
    if (filters.hasEmail) {
      qb.andWhere(`NOT ${empty(`${alias}.emailAddress`)}`);
    }
    if (filters.hasPhone) {
      qb.andWhere(`NOT ${empty(`${alias}.phoneNo`)}`);
    }
    if (filters.paymentTerms) {
      qb.andWhere(`LOWER(${alias}.paymentTerms) LIKE LOWER(:payTerms)`, {
        payTerms: `%${filters.paymentTerms.replace(/\s+/g, "%")}%`,
      });
    }
    if (filters.shippingMethod) {
      qb.andWhere(`LOWER(${alias}.shippingMethod) LIKE LOWER(:shipMethod)`, {
        shipMethod: `%${filters.shippingMethod}%`,
      });
    }
    if (filters.tier) {
      qb.andWhere(`LOWER(${alias}.customerTier) LIKE LOWER(:tier)`, {
        tier: `%${filters.tier}%`,
      });
    }
    if (filters.tierExclude) {
      qb.andWhere(
        `(${alias}.customerTier IS NULL OR LOWER(${alias}.customerTier) NOT LIKE LOWER(:tierEx))`,
        { tierEx: `%${filters.tierExclude}%` }
      );
    }
    if (filters.currency) {
      qb.andWhere(`UPPER(${alias}.currencyCode) = UPPER(:currency)`, {
        currency: filters.currency,
      });
    }
    if (filters.hasCreditLimit) {
      qb.andWhere(`${alias}.creditLimit IS NOT NULL AND ${alias}.creditLimit > 0`);
    }
    if (filters.noCreditLimit) {
      qb.andWhere(`(${alias}.creditLimit IS NULL OR ${alias}.creditLimit <= 0)`);
    }
    if (filters.creditLimitMin != null) {
      qb.andWhere(`${alias}.creditLimit >= :clMin`, { clMin: filters.creditLimitMin });
    }
    if (filters.creditLimitMax != null) {
      qb.andWhere(`${alias}.creditLimit <= :clMax`, { clMax: filters.creditLimitMax });
    }
    if (filters.addressContains) {
      qb.andWhere(
        `(LOWER(${alias}.address) LIKE LOWER(:addr) OR LOWER(${alias}.billingAddress) LIKE LOWER(:addr) OR LOWER(${alias}.shippingAddress) LIKE LOWER(:addr))`,
        { addr: `%${filters.addressContains}%` }
      );
    }
    if (filters.billingContains) {
      qb.andWhere(`LOWER(${alias}.billingAddress) LIKE LOWER(:billAddr)`, {
        billAddr: `%${filters.billingContains}%`,
      });
    }
    if (filters.shippingContains) {
      qb.andWhere(`LOWER(${alias}.shippingAddress) LIKE LOWER(:shipAddr)`, {
        shipAddr: `%${filters.shippingContains}%`,
      });
    }
    if (filters.sameBillingShipping) {
      qb.andWhere(
        `TRIM(COALESCE(${alias}.billingAddress, '')) = TRIM(COALESCE(${alias}.shippingAddress, '')) AND TRIM(COALESCE(${alias}.billingAddress, '')) != ''`
      );
    }
    if (filters.differentBillingShipping) {
      qb.andWhere(
        `TRIM(COALESCE(${alias}.billingAddress, '')) != TRIM(COALESCE(${alias}.shippingAddress, '')) AND TRIM(COALESCE(${alias}.billingAddress, '')) != '' AND TRIM(COALESCE(${alias}.shippingAddress, '')) != ''`
      );
    }
    if (filters.notesContains) {
      qb.andWhere(`LOWER(${alias}.notes) LIKE LOWER(:notesKw)`, {
        notesKw: `%${filters.notesContains}%`,
      });
    }
    if (filters.industryContains) {
      qb.andWhere(`LOWER(${alias}.industry) LIKE LOWER(:indKw)`, {
        indKw: `%${filters.industryContains}%`,
      });
    }
    if (filters.hasDocuments) {
      qb.andWhere(`(${alias}.attachments IS NOT NULL AND TRIM(${alias}.attachments) NOT IN ('', '[]', 'null'))`);
    }
    if (filters.missingDocuments) {
      qb.andWhere(
        `(${alias}.attachments IS NULL OR TRIM(${alias}.attachments) IN ('', '[]', 'null'))`
      );
    }
    if (filters.missingField) {
      const fieldMap: Record<string, string> = {
        address: `${alias}.address`,
        shipping: `${alias}.shippingAddress`,
        email: `${alias}.emailAddress`,
        phone: `${alias}.phoneNo`,
      };
      const col = fieldMap[filters.missingField];
      if (col) qb.andWhere(empty(col));
      else if (filters.missingField === "any") {
        qb.andWhere(
          `(${empty(`${alias}.emailAddress`)} OR ${empty(`${alias}.phoneNo`)} OR ${empty(`${alias}.address`)})`
        );
      }
    }
    return qb;
  }

  static async searchCustomersWithFilters(
    filters: CustomerSearchFilters,
    limit = 10,
    offset = 0
  ): Promise<Customer[]> {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    const qb = repo.createQueryBuilder("c").orderBy("c.customerName", "ASC");
    this.applyCustomerSearchFilters(qb, filters);
    return qb.skip(Math.max(0, offset)).take(limit).getMany();
  }

  static async countCustomersWithFilters(filters: CustomerSearchFilters): Promise<number> {
    if (!AppDataSource.isInitialized) return 0;
    const repo = AppDataSource.getRepository(Customer);
    const qb = repo.createQueryBuilder("c");
    this.applyCustomerSearchFilters(qb, filters);
    return qb.getCount();
  }

  static async getCustomerStatusBreakdown() {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{ status: string; count: string }> = await AppDataSource.query(
      `SELECT COALESCE(NULLIF(TRIM(c.status), ''), 'Active') AS status, COUNT(*) AS count
         FROM customers c
        GROUP BY COALESCE(NULLIF(TRIM(c.status), ''), 'Active')
        ORDER BY count DESC`
    );
    return rows.map((r) => ({
      status: r.status,
      count: Number(r.count || 0),
    }));
  }

  static async findDuplicateCustomerNames(limit = 15) {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{ customerName: string; count: string; codes: string }> =
      await AppDataSource.query(
        `SELECT LOWER(TRIM(c.customerName)) AS customerName,
                COUNT(*) AS count,
                GROUP_CONCAT(c.customerCode ORDER BY c.customerCode SEPARATOR ', ') AS codes
           FROM customers c
          GROUP BY LOWER(TRIM(c.customerName))
         HAVING COUNT(*) > 1
          ORDER BY count DESC, customerName ASC
          LIMIT ?`,
        [limit]
      );
    return rows.map((r) => ({
      customerName: r.customerName,
      count: Number(r.count || 0),
      codes: String(r.codes || ""),
    }));
  }

  static async findCustomersWithMissingFields(
    field: string,
    limit = 10,
    offset = 0
  ): Promise<Customer[]> {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    const qb = repo.createQueryBuilder("c").orderBy("c.customerName", "ASC");

    const empty = (col: string) =>
      `(${col} IS NULL OR TRIM(${col}) = '' OR LOWER(TRIM(${col})) IN ('not specified', 'n/a', '-'))`;

    switch (field) {
      case "address":
        qb.where(empty("c.address"));
        break;
      case "shipping":
        qb.where(empty("c.shippingAddress"));
        break;
      case "email":
        qb.where(empty("c.emailAddress"));
        break;
      case "phone":
        qb.where(empty("c.phoneNo"));
        break;
      default:
        qb.where(
          `(${empty("c.emailAddress")} OR ${empty("c.phoneNo")} OR ${empty("c.address")} OR ${empty("c.billingAddress")} OR ${empty("c.shippingAddress")})`
        );
        break;
    }

    return qb.skip(Math.max(0, offset)).take(limit).getMany();
  }

  static async countCustomersWithMissingFields(field: string): Promise<number> {
    if (!AppDataSource.isInitialized) return 0;
    const repo = AppDataSource.getRepository(Customer);
    const qb = repo.createQueryBuilder("c");
    const empty = (col: string) =>
      `(${col} IS NULL OR TRIM(${col}) = '' OR LOWER(TRIM(${col})) IN ('not specified', 'n/a', '-'))`;

    switch (field) {
      case "address":
        qb.where(empty("c.address"));
        break;
      case "shipping":
        qb.where(empty("c.shippingAddress"));
        break;
      case "email":
        qb.where(empty("c.emailAddress"));
        break;
      case "phone":
        qb.where(empty("c.phoneNo"));
        break;
      default:
        qb.where(
          `(${empty("c.emailAddress")} OR ${empty("c.phoneNo")} OR ${empty("c.address")} OR ${empty("c.billingAddress")} OR ${empty("c.shippingAddress")})`
        );
        break;
    }
    return qb.getCount();
  }

  static async getCustomerLocationBreakdown(limit = 8) {
    if (!AppDataSource.isInitialized) return [];
    const rows: Array<{ location: string; count: string }> = await AppDataSource.query(
      `SELECT TRIM(SUBSTRING_INDEX(c.address, ',', -1)) AS location, COUNT(*) AS count
         FROM customers c
        WHERE c.address IS NOT NULL AND TRIM(c.address) != ''
        GROUP BY TRIM(SUBSTRING_INDEX(c.address, ',', -1))
        HAVING location != ''
        ORDER BY count DESC
        LIMIT ?`,
      [limit]
    );
    return rows.map((r) => ({
      location: r.location,
      count: Number(r.count || 0),
    }));
  }

  static async getRecentlyAddedCustomers(limit = 10, withinDays?: number) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    const qb = repo.createQueryBuilder("c").orderBy("c.createdAt", "DESC");
    if (withinDays && withinDays > 0) {
      qb.where("c.createdAt >= DATE_SUB(NOW(), INTERVAL :days DAY)", { days: withinDays });
    }
    return qb.take(limit).getMany();
  }

  static async getOldestCustomers(limit = 10) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Customer);
    return repo
      .createQueryBuilder("c")
      .orderBy("c.createdAt", "ASC")
      .take(limit)
      .getMany();
  }
}

export function formatPOListForReply(pos: PurchaseOrder[]): string {
  if (!pos.length) return "No purchase orders found.";
  return pos
    .map((po) => {
      const vendor = po.vendor?.vendorName || "not specified";
      return `• ${po.poNumber} | ${vendor} | Status: ${po.status || "not specified"} | Receiving: ${po.receivingStatus || "not specified"}`;
    })
    .join("\n");
}

export function formatCustomerListForReply(customers: Customer[]): string {
  if (!customers.length) return "No customers found.";
  return customers
    .map(
      (c) =>
        `• ${c.customerName} | ${c.emailAddress || "no email"} | ${c.phoneNo || "no phone"}`
    )
    .join("\n");
}

export function formatVendorListForReply(vendors: Vendor[]): string {
  if (!vendors.length) return "No vendors found.";
  return vendors
    .map(
      (v) =>
        `• ${v.vendorName} | ${v.emailAddress || "no email"} | Terms: ${v.paymentTerms || "not specified"}`
    )
    .join("\n");
}

export { formatMoney, formatDate };
