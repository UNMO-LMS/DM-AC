import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { logRecordHistory, broadcastDeletionNotification } from "../services/recordHistoryService";
import { afterRecordDelete, afterRecordSave, checkRecordSave } from "../services/workflow/recordTagCheck";
import {
  linkCustomerToMatchingItems,
  listItemsForCustomer,
} from "../services/customerKeywordLinkService";
import { ILike } from "typeorm";
import csv from "csv-parser";
import { Readable } from "stream";
import { sortBySearchRelevance } from "../utils/searchRelevance";

type CustomerAction = "created" | "updated" | "deleted";

function normalizeCustomerName(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function formatSavedAddress(addr: any): string {
  if (!addr || typeof addr !== "object") return "";
  return [addr.addressName, addr.address1, addr.address2]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

async function broadcastCustomerNotification(
  customer: any,
  action: CustomerAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const identifier = customer.customerName || "Customer";
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New customer added by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔔 Customer updated by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔔 Customer deleted by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "customer",
        icon: "🔔",
        meta: { customerId: customer.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Customer notification error:", err);
  }
}

// POST /api/customers/add
export const addCustomer = async (req: Request, res: Response) => {
  try {
    const {
      customerName,
      phoneNo,
      emailAddress,
      shippingMethod,
      address,
      billingAddress,
      shippingAddress,
      paymentTerms,
      notes,
      pointsOfContact,
      savedAddresses,
      phoneNumbers,
      attachments,
      company,
      status,
      profilePicture,
      currencyCode,
      customerTier,
      industry,
      creditLimit,
    } = req.body;

    const normalizedCustomerName = normalizeCustomerName(customerName);

    let resolvedPhoneNo = String(phoneNo ?? "").trim();
    if (!resolvedPhoneNo && Array.isArray(phoneNumbers) && phoneNumbers.length > 0) {
      const primaryPhone =
        phoneNumbers.find((p: any) => Boolean(p?.isPrimary) && String(p?.number ?? "").trim()) ||
        phoneNumbers.find((p: any) => String(p?.number ?? "").trim());
      if (primaryPhone) resolvedPhoneNo = String(primaryPhone.number).trim();
    }
    const normalizedPhone = resolvedPhoneNo;

    let resolvedBillingAddress = billingAddress;
    let resolvedShippingAddress = shippingAddress;
    if (Array.isArray(savedAddresses) && savedAddresses.length > 0) {
      const primaryBilling = savedAddresses.find((a: any) => Boolean(a?.primaryBilling));
      const formattedPrimaryBilling = formatSavedAddress(primaryBilling);
      if (formattedPrimaryBilling && !String(resolvedBillingAddress ?? "").trim()) {
        resolvedBillingAddress = formattedPrimaryBilling;
      }
      const primaryShipping = savedAddresses.find((a: any) => Boolean(a?.primaryShipping));
      const formattedPrimaryShipping = formatSavedAddress(primaryShipping);
      if (formattedPrimaryShipping && !String(resolvedShippingAddress ?? "").trim()) {
        resolvedShippingAddress = formattedPrimaryShipping;
      }
    }

    if (!normalizedCustomerName || !normalizedPhone) {
      return res.status(400).json({ ok: false, message: "Customer name and phone number are required" });
    }

    const customerRepo = AppDataSource.getRepository(Customer);

    // Check for duplicate customer name
    const existingCustomer = await customerRepo.findOne({
      where: { customerName: ILike(normalizedCustomerName) }
    });

    if (existingCustomer) {
      return res.status(409).json({
        ok: false,
        message: `A customer with the name "${normalizedCustomerName}" already exists. Please use a different name.`
      });
    }

    // Create new customer instance
    const newCustomer = customerRepo.create({
      customerName: normalizedCustomerName,
      phoneNo: normalizedPhone,
      emailAddress,
      shippingMethod,
      address: address || resolvedBillingAddress,
      billingAddress: resolvedBillingAddress,
      shippingAddress: resolvedShippingAddress,
      paymentTerms,
      notes,
      company,
      pointsOfContact:
        Array.isArray(pointsOfContact) && pointsOfContact.length > 0
          ? JSON.stringify(pointsOfContact)
          : null,
      savedAddresses:
        Array.isArray(savedAddresses) && savedAddresses.length > 0
          ? JSON.stringify(savedAddresses)
          : null,
      phoneNumbers:
        Array.isArray(phoneNumbers) && phoneNumbers.length > 0
          ? JSON.stringify(phoneNumbers)
          : null,
      attachments:
        Array.isArray(attachments) && attachments.length > 0
          ? JSON.stringify(attachments)
          : null,
      profilePicture: profilePicture || null,
      status: status ?? "Pending",
      customerCode: `CUST-${Math.floor(1000 + Math.random() * 9000)}`,
      currencyCode: currencyCode || null,
      customerTier: customerTier || null,
      industry: industry?.trim() || null,
      creditLimit: creditLimit != null ? Number(creditLimit) : null,
    });

    // Save to database
    await customerRepo.save(newCustomer);

    if (newCustomer.industry) {
      try {
        await linkCustomerToMatchingItems(newCustomer.id, newCustomer.industry);
      } catch (e) {
        console.warn("Customer keyword item backfill failed:", e);
      }
    }

    const userId = (req as any).userId || null;
    await broadcastCustomerNotification(newCustomer, "created", userId);
    await logRecordHistory({
      recordType: "customer",
      recordId: newCustomer.id,
      action: "created",
      userId,
    });

    const workflowViolations = await afterRecordSave({
      entityType: "customer",
      entityId: newCustomer.id,
      label: `Customer ${newCustomer.customerName || newCustomer.id}`,
      userId,
    });
    res.status(200).json({ ok: true, message: "Customer added successfully!", customer: newCustomer, workflowViolations });
  } catch (err) {
    console.error("❌ Error adding customer:", err);
    res.status(500).json({ ok: false, message: "Internal server error" });
  }
};

export const getAllCustomers = async (req: Request, res: Response) => {
  try {
    const repo = AppDataSource.getRepository(Customer);
    const customers = await repo.find({
      order: { createdAt: "DESC" },
    });

    const soSums = await AppDataSource.getRepository(SalesOrder)
      .createQueryBuilder("so")
      .select("so.customer_id", "customerId")
      .addSelect("SUM(COALESCE(so.total_amount, 0))", "total")
      .where("LOWER(COALESCE(so.status, '')) NOT IN ('cancelled')")
      .groupBy("so.customer_id")
      .getRawMany();

    const qSums = await AppDataSource.getRepository(Quotation)
      .createQueryBuilder("q")
      .select("q.customer_id", "customerId")
      .addSelect("SUM(COALESCE(q.total_amount, 0))", "total")
      .where("LOWER(COALESCE(q.status, '')) NOT IN ('rejected', 'cancelled')")
      .groupBy("q.customer_id")
      .getRawMany();

    const soMap = new Map(soSums.map(s => [s.customerId, Number(s.total || 0)]));
    const qMap = new Map(qSums.map(q => [q.customerId, Number(q.total || 0)]));

    const result = customers.map(c => {
      const soTotal = soMap.get(c.id) || 0;
      const qTotal = qMap.get(c.id) || 0;
      return {
        ...c,
        totalPurchaseAmount: soTotal + qTotal
      };
    });

    res.json({ ok: true, customers: result });
  } catch (err) {
    console.error("Error fetching customers:", err);
    res.status(500).json({ ok: false, message: "Failed to fetch customers" });
  }
};

export const updateCustomer = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const repo = AppDataSource.getRepository(Customer);

    const customer = await repo.findOneBy({ id: Number(id) });
    if (!customer) {
      return res.status(404).json({ ok: false, message: "Customer not found" });
    }

    // Check for duplicate customer name if it's being changed
    const incomingCustomerName = typeof updateData.customerName === "string" ? normalizeCustomerName(updateData.customerName) : "";
    if (incomingCustomerName && incomingCustomerName !== normalizeCustomerName(customer.customerName)) {
      const existingCustomer = await repo.findOne({
        where: { customerName: ILike(incomingCustomerName) }
      });

      if (existingCustomer) {
        return res.status(409).json({
          ok: false,
          message: `A customer with the name "${incomingCustomerName}" already exists. Please use a different name.`
        });
      }
      updateData.customerName = incomingCustomerName;
    }

    if (updateData.pointsOfContact !== undefined) {
      updateData.pointsOfContact =
        Array.isArray(updateData.pointsOfContact) && updateData.pointsOfContact.length > 0
          ? JSON.stringify(updateData.pointsOfContact)
          : null;
    }

    if (updateData.savedAddresses !== undefined) {
      const rawAddresses = updateData.savedAddresses;
      if (Array.isArray(rawAddresses) && rawAddresses.length > 0) {
        const primaryBilling = rawAddresses.find((a: any) => Boolean(a?.primaryBilling));
        const formattedBilling = formatSavedAddress(primaryBilling);
        if (formattedBilling && updateData.billingAddress === undefined) {
          updateData.billingAddress = formattedBilling;
        }
        const primaryShipping = rawAddresses.find((a: any) => Boolean(a?.primaryShipping));
        const formattedShipping = formatSavedAddress(primaryShipping);
        if (formattedShipping && updateData.shippingAddress === undefined) {
          updateData.shippingAddress = formattedShipping;
        }
        updateData.savedAddresses = JSON.stringify(rawAddresses);
      } else {
        updateData.savedAddresses = null;
      }
    }

    if (updateData.phoneNumbers !== undefined) {
      const rawPhones = updateData.phoneNumbers;
      if (Array.isArray(rawPhones) && rawPhones.length > 0) {
        const primaryPhone =
          rawPhones.find((p: any) => Boolean(p?.isPrimary) && String(p?.number ?? "").trim()) ||
          rawPhones.find((p: any) => String(p?.number ?? "").trim());
        if (primaryPhone && updateData.phoneNo === undefined) {
          updateData.phoneNo = String(primaryPhone.number).trim();
        }
        updateData.phoneNumbers = JSON.stringify(rawPhones);
      } else {
        updateData.phoneNumbers = null;
      }
    }

    if (typeof updateData.billingAddress === "string" && updateData.address === undefined) {
      updateData.address = updateData.billingAddress;
    }

    if (updateData.attachments !== undefined) {
      updateData.attachments =
        Array.isArray(updateData.attachments) && updateData.attachments.length > 0
          ? JSON.stringify(updateData.attachments)
          : null;
    }
    if (typeof updateData.industry === "string") {
      updateData.industry = updateData.industry.trim() || null;
    }
    const actorId = (req as any).userId || null;
    const tagCheck = await checkRecordSave({
      entityType: "customer",
      entityId: customer.id,
      before: customer,
      after: { ...customer, ...updateData },
      userId: actorId,
    });
    if (tagCheck.lock) {
      return res.status(403).json({ ok: false, code: "TAG_LOCKED", message: tagCheck.lock });
    }

    repo.merge(customer, updateData);
    const updatedCustomer = await repo.save(customer);

    if (updateData.industry !== undefined) {
      try {
        await linkCustomerToMatchingItems(updatedCustomer.id, updatedCustomer.industry);
      } catch (e) {
        console.warn("Customer keyword item backfill failed:", e);
      }
    }

    const userId = (req as any).userId || null;
    const isInitialCreate = Boolean(updateData.isInitialCreate);
    if (!isInitialCreate) {
      await broadcastCustomerNotification(updatedCustomer, "updated", userId);
      await logRecordHistory({
        recordType: "customer",
        recordId: updatedCustomer.id,
        action: "updated",
        userId,
      });
    }

    const workflowViolations = await afterRecordSave({
      entityType: "customer",
      entityId: updatedCustomer.id,
      label: `Customer ${updatedCustomer.customerName || updatedCustomer.id}`,
      userId,
      userRole: (req as any).userRole,
      check: tagCheck,
    });

    res.json({
      ok: true,
      message: "Customer updated successfully",
      customer: updatedCustomer,
      workflowViolations,
    });
  } catch (error) {
    console.error("❌ Update error:", error);
    res
      .status(500)
      .json({ ok: false, message: "Internal server error" });
  }
};

export async function ensureCustomerActive(customerId?: number | null): Promise<void> {
  if (!customerId) return;
  try {
    const customerRepo = AppDataSource.getRepository(Customer);
    const customer = await customerRepo.findOne({ where: { id: Number(customerId) } });
    if (customer && customer.status !== "Active") {
      customer.status = "Active";
      await customerRepo.save(customer);
      console.log(`[CustomerStatus] Customer #${customerId} (${customer.customerName}) auto-activated on document linkage.`);
    }
  } catch (err) {
    console.error("[CustomerStatus] Failed to auto-activate customer:", err);
  }
}

export const searchCustomers = async (req: Request, res: Response) => {
  const name = (req.query.name as string) || (req.query.q as string);
  if (!name || !name.trim()) return res.status(400).json({ message: "Customer name is required" });

  const query = name.trim();
  const lowerQ = query.toLowerCase();

  try {
    const customerRepo = AppDataSource.getRepository(Customer);
    const cleanNum = Number(query.replace(/^#|^cust-?/i, "").trim());
    const hasNum = !Number.isNaN(cleanNum) && cleanNum > 0;

    const qb = customerRepo.createQueryBuilder("c");
    if (hasNum) {
      qb.where(
        "c.id = :idNum OR c.customerName LIKE :name OR c.company LIKE :name OR c.customerCode LIKE :name OR c.emailAddress LIKE :name",
        { idNum: cleanNum, name: `%${query}%` }
      );
    } else {
      qb.where(
        "c.customerName LIKE :name OR c.company LIKE :name OR c.customerCode LIKE :name OR c.emailAddress LIKE :name",
        { name: `%${query}%` }
      );
    }

    qb.addOrderBy(
      `CASE
        WHEN LOWER(c.customerName) = :lowerQ THEN 1
        WHEN LOWER(c.customerName) LIKE :startsWith THEN 2
        WHEN LOWER(c.customerName) LIKE :wordStarts THEN 3
        WHEN LOWER(COALESCE(c.company, '')) LIKE :startsWith THEN 4
        WHEN LOWER(COALESCE(c.customerCode, '')) LIKE :startsWith THEN 5
        WHEN LOWER(c.customerName) LIKE :name THEN 6
        ELSE 7
      END`,
      "ASC"
    );
    qb.addOrderBy("c.id", "DESC");
    qb.setParameters({
      lowerQ,
      startsWith: `${lowerQ}%`,
      wordStarts: `% ${lowerQ}%`,
      name: `%${query}%`,
      ...(hasNum ? { idNum: cleanNum } : {}),
    });

    const rawCustomers = await qb.take(50).getMany();

    const customers = sortBySearchRelevance(rawCustomers, query, (c) => [
      { text: c.customerName, weight: 1.0 },
      { text: c.customerCode, weight: 0.9 },
      { text: c.company, weight: 0.8 },
      { text: c.emailAddress, weight: 0.5 },
    ]);

    console.log(`[searchCustomers] query="${query}" results=${customers.length}`, customers.map(c => ({ id: c.id, name: c.customerName, status: c.status, pp: c.profilePicture })));
    res.status(200).json(customers);
  } catch (error) {
    console.error("Error searching customers:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getCustomerById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid customer id" });
    }

    const repo = AppDataSource.getRepository(Customer);
    const customer = await repo.findOne({ where: { id } });
    if (!customer) {
      return res.status(404).json({ ok: false, message: "Customer not found" });
    }

    return res.json({ ok: true, customer });
  } catch (error) {
    console.error("❌ Error fetching customer:", error);
    return res.status(500).json({ ok: false, message: "Internal server error" });
  }
};

/** Directory of catalog items linked to this customer via Customer Keyword. */
export const getCustomerItems = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid customer id" });
    }

    const customer = await AppDataSource.getRepository(Customer).findOne({ where: { id } });
    if (!customer) {
      return res.status(404).json({ ok: false, message: "Customer not found" });
    }

    const items = await listItemsForCustomer(id);
    return res.json({
      ok: true,
      customerId: id,
      keyword: customer.industry || null,
      items,
    });
  } catch (error) {
    console.error("Error fetching customer items:", error);
    return res.status(500).json({ ok: false, message: "Internal server error" });
  }
};

export const deleteCustomer = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ ok: false, message: "Invalid customer id" });
    }

    const customerRepo = AppDataSource.getRepository(Customer);
    const quotationRepo = AppDataSource.getRepository(Quotation);
    const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
    const purchaseOrderRepo = AppDataSource.getRepository(PurchaseOrder);

    const customer = await customerRepo.findOne({ where: { id } });
    if (!customer) {
      return res.status(404).json({ ok: false, message: "Customer not found" });
    }

    const quotationCount = await quotationRepo.count({
      where: { customer: { id } },
    });

    const salesOrderCount = await salesOrderRepo.count({
      where: { customer: { id } },
    });

    const purchaseOrderCount = await purchaseOrderRepo.count({
      where: { customerId: id },
    });

    const linkedParts: string[] = [];
    if (quotationCount > 0) linkedParts.push("Quotations");
    if (salesOrderCount > 0) linkedParts.push("Sales Orders");
    if (purchaseOrderCount > 0) linkedParts.push("Purchase Orders");

    if (linkedParts.length > 0) {
      const linkedLabel =
        linkedParts.length === 1
          ? linkedParts[0]
          : linkedParts.length === 2
            ? `${linkedParts[0]} and ${linkedParts[1]}`
            : `${linkedParts.slice(0, -1).join(", ")}, and ${linkedParts[linkedParts.length - 1]}`;
      return res.status(400).json({
        ok: false,
        message: `This customer has ${linkedLabel}. Please delete or reassign those records before deleting the customer.`,
      });
    }


    const removedCustomerId = customer.id;
    await customerRepo.remove(customer);
    await afterRecordDelete("customer", removedCustomerId);

    const userId = (req as any).userId ? Number((req as any).userId) : null;

    // Remove prior customer activity notifications so Recent Activity doesn't keep
    // dangling links/names for a deleted customer.
    try {
      const notificationRepo = AppDataSource.getRepository(Notification);
      const related = await notificationRepo.find({
        where: { type: "customer" },
        take: 500,
        order: { createdAt: "DESC" },
      });
      const toRemove = related.filter((n) => {
        const metaId = n.meta?.customerId;
        if (metaId != null && Number(metaId) === id) return true;
        const msg = (n.message || "").toLowerCase();
        const name = (customer.customerName || "").toLowerCase().trim();
        return Boolean(name) && msg.includes(name) && !msg.includes("deleted");
      });
      if (toRemove.length) {
        await notificationRepo.remove(toRemove);
      }
    } catch (notifErr) {
      console.warn("Failed to clean customer notifications after delete:", notifErr);
    }

    await logRecordHistory({
      recordType: "customer",
      recordId: id,
      action: "deleted",
      userId,
      summary: `Deleted Customer ${customer.customerName || `#${customer.id}`}`,
    });
    await broadcastDeletionNotification({
      entityName: "Customer",
      identifier: customer.customerName || `#${customer.id}`,
      userId,
      meta: { customerId: customer.id, action: "deleted" },
    });

    return res.json({ ok: true, message: "Customer deleted successfully" });

  } catch (error) {
    console.error("❌ Error deleting customer:", error);
    return res.status(500).json({ ok: false, message: "Failed to delete customer" });
  }
};

export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const customerRepo = AppDataSource.getRepository(Customer);
    const salesOrderRepo = AppDataSource.getRepository(SalesOrder);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // 1. KPIs
    const totalCustomers = await customerRepo.count();

    const newThisMonth = await customerRepo.createQueryBuilder("c")
      .where("c.createdAt >= :startOfMonth", { startOfMonth })
      .getCount();

    const activeMembers = await customerRepo.count({ where: { status: "Active" } });

    const revenueResult = await salesOrderRepo.createQueryBuilder("so")
      .select("SUM(so.total_amount)", "totalRevenue")
      .getRawOne();

    const totalRevenue = revenueResult?.totalRevenue || 0;

    // --- KPI Changes (MoM) ---
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const totalCustomersLastMonth = await customerRepo.createQueryBuilder("c")
      .where("c.createdAt <= :endOfLastMonth", { endOfLastMonth })
      .getCount();

    const newLastMonth = await customerRepo.createQueryBuilder("c")
      .where("c.createdAt >= :startOfLastMonth AND c.createdAt <= :endOfLastMonth", { startOfLastMonth, endOfLastMonth })
      .getCount();

    const activeLastMonth = await customerRepo.createQueryBuilder("c")
      .where("c.status = 'Active' AND c.createdAt <= :endOfLastMonth", { endOfLastMonth })
      .getCount();

    const revenueResultLastMonth = await salesOrderRepo.createQueryBuilder("so")
      .select("SUM(so.total_amount)", "totalRevenue")
      .where("so.created_at >= :startOfLastMonth AND so.created_at <= :endOfLastMonth", { startOfLastMonth, endOfLastMonth })
      .getRawOne();
    const revenueLastMonth = revenueResultLastMonth?.totalRevenue || 0;

    const revenueResultThisMonth = await salesOrderRepo.createQueryBuilder("so")
      .select("SUM(so.total_amount)", "totalRevenue")
      .where("so.created_at >= :startOfMonth", { startOfMonth })
      .getRawOne();
    const revenueThisMonth = revenueResultThisMonth?.totalRevenue || 0;

    const calcPercent = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? "+100%" : "0%";
      const diff = ((current - previous) / previous) * 100;
      return `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`;
    };

    const kpiChanges = {
      totalCustomers: calcPercent(totalCustomers, totalCustomersLastMonth),
      newThisMonth: calcPercent(newThisMonth, newLastMonth),
      activeMembers: calcPercent(activeMembers, activeLastMonth),
      totalRevenue: calcPercent(revenueThisMonth, revenueLastMonth),
    };

    // 2. Segmentation by Customer Tier (VIP, Platinum, Gold, Silver, Bronze, Not Set)
    const allCustomers = await customerRepo.find({ select: ["id", "customerTier"] });
    const tierCounts: Record<string, number> = {
      VIP: 0,
      Platinum: 0,
      Gold: 0,
      Silver: 0,
      Bronze: 0,
      "Not Set": 0,
    };

    for (const customer of allCustomers) {
      const rawTier = (customer.customerTier || "").trim();
      const matchedKey = Object.keys(tierCounts).find(
        (k) => k.toLowerCase() === rawTier.toLowerCase()
      );
      if (matchedKey) {
        tierCounts[matchedKey]++;
      } else if (rawTier) {
        tierCounts[rawTier] = (tierCounts[rawTier] || 0) + 1;
      } else {
        tierCounts["Not Set"]++;
      }
    }

    const segmentation = Object.entries(tierCounts).map(([name, value]) => ({
      name,
      value,
    }));

    // 3. Top Customers dynamically tracking ranking change
    const formatAmount = (num: number) => {
      if (num >= 1000000) return `£${(num / 1000000).toFixed(2)}M`;
      if (num >= 1000) return `£${(num / 1000).toFixed(1)}k`;
      return `£${num.toLocaleString()}`;
    };

    const rawCurrentQuery = `
      SELECT 
        MIN(c.id) as "customerId",
        MAX(c.customerName) as "customerName",
        MAX(c.industry) as "industry",
        MAX(c.company) as "company",
        COALESCE(SUM(combined.total_amount), 0) as "totalSpend"
      FROM customers c
      LEFT JOIN (
        SELECT customer_id, customer_name, total_amount FROM sales_orders WHERE LOWER(status) NOT IN ('cancelled', 'rejected')
        UNION ALL
        SELECT customer_id, customer_name, total_amount FROM quotations WHERE LOWER(status) NOT IN ('cancelled', 'rejected') AND sales_order_id IS NULL
      ) as combined ON (combined.customer_id = c.id OR LOWER(combined.customer_name) = LOWER(c.customerName))
      GROUP BY LOWER(TRIM(c.customerName))
      HAVING totalSpend > 0
      ORDER BY totalSpend DESC
    `;
    const currentRankings = await AppDataSource.query(rawCurrentQuery);

    const rawPrevQuery = `
      SELECT 
        MIN(c.id) as "customerId",
        MAX(c.customerName) as "customerName",
        COALESCE(SUM(combined.total_amount), 0) as "totalSpend"
      FROM customers c
      LEFT JOIN (
        SELECT customer_id, customer_name, total_amount FROM sales_orders WHERE LOWER(status) NOT IN ('cancelled', 'rejected') AND created_at < DATE_FORMAT(NOW(), '%Y-%m-01')
        UNION ALL
        SELECT customer_id, customer_name, total_amount FROM quotations WHERE LOWER(status) NOT IN ('cancelled', 'rejected') AND createdAt < DATE_FORMAT(NOW(), '%Y-%m-01') AND sales_order_id IS NULL
      ) as combined ON (combined.customer_id = c.id OR LOWER(combined.customer_name) = LOWER(c.customerName))
      GROUP BY LOWER(TRIM(c.customerName))
      HAVING totalSpend > 0
      ORDER BY totalSpend DESC
    `;
    const prevRankingsRaw = await AppDataSource.query(rawPrevQuery);

    const rawPrev14DaysQuery = `
      SELECT 
        MIN(c.id) as "customerId",
        MAX(c.customerName) as "customerName",
        COALESCE(SUM(combined.total_amount), 0) as "totalSpend"
      FROM customers c
      LEFT JOIN (
        SELECT customer_id, customer_name, total_amount FROM sales_orders WHERE LOWER(status) NOT IN ('cancelled', 'rejected') AND created_at < DATE_SUB(NOW(), INTERVAL 7 DAY)
        UNION ALL
        SELECT customer_id, customer_name, total_amount FROM quotations WHERE LOWER(status) NOT IN ('cancelled', 'rejected') AND createdAt < DATE_SUB(NOW(), INTERVAL 7 DAY) AND sales_order_id IS NULL
      ) as combined ON (combined.customer_id = c.id OR LOWER(combined.customer_name) = LOWER(c.customerName))
      GROUP BY LOWER(TRIM(c.customerName))
      HAVING totalSpend > 0
      ORDER BY totalSpend DESC
    `;
    const prev14DaysRankingsRaw = await AppDataSource.query(rawPrev14DaysQuery);

    const prevRankings = prevRankingsRaw.length > 0 ? prevRankingsRaw : prev14DaysRankingsRaw;

    const finalTopCustomers = currentRankings.slice(0, 5).map((tc: any, index: number) => {
      const currentRank = index + 1;
      const tcNameClean = (tc.customerName || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "");

      const prevIndex = prevRankings.findIndex((p: any) => {
        if (Number(p.customerId) === Number(tc.customerId)) return true;
        const pNameClean = (p.customerName || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "");
        if (pNameClean === tcNameClean) return true;
        if (pNameClean.length > 4 && tcNameClean.length > 4 && (pNameClean.includes(tcNameClean) || tcNameClean.includes(pNameClean))) return true;
        return false;
      });

      let rankChange = 0;
      if (prevIndex !== -1) {
        const prevRank = prevIndex + 1;
        rankChange = prevRank - currentRank;
      } else {
        rankChange = 1; // Default new entrant into top 5
      }

      // Avoid -0
      if (Object.is(rankChange, -0) || rankChange === 0) rankChange = 0;

      return {
        id: tc.customerId,
        name: tc.customerName || "Unknown Customer",
        industry: tc.industry || "General Industry",
        company: tc.company || "N/A",
        amount: formatAmount(Number(tc.totalSpend || 0)),
        rankChange
      };
    });

    // 4. Growth Chart (Factual Data for current year)
    const currentYear = new Date().getFullYear();

    const newCustomersRaw = await customerRepo.createQueryBuilder("c")
      .select("MONTH(c.createdAt)", "month")
      .addSelect("COUNT(c.id)", "count")
      .where("YEAR(c.createdAt) = :year", { year: currentYear })
      .groupBy("MONTH(c.createdAt)")
      .getRawMany();

    const returningOrdersRaw = await salesOrderRepo.createQueryBuilder("so")
      .innerJoin(Customer, "c", "c.id = so.customer_id")
      .select("MONTH(so.created_at)", "month")
      .addSelect("so.customer_id", "customerId")
      .addSelect("c.createdAt", "customerCreatedAt")
      .where("YEAR(so.created_at) = :year", { year: currentYear })
      .getRawMany();

    const returningByMonth = new Map<number, Set<number>>();
    for (const row of returningOrdersRaw) {
      const monthNum = Number(row.month);
      const monthStart = new Date(currentYear, monthNum - 1, 1);
      const customerCreatedAt = new Date(row.customerCreatedAt);
      if (customerCreatedAt >= monthStart) continue;
      if (!returningByMonth.has(monthNum)) returningByMonth.set(monthNum, new Set());
      returningByMonth.get(monthNum)!.add(Number(row.customerId));
    }

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const growthChart = months.slice(0, now.getMonth() + 1).map((month, index) => {
      const monthNum = index + 1;
      const newCustMatch = newCustomersRaw.find(r => Number(r.month) === monthNum);
      const returningSet = returningByMonth.get(monthNum);
      return {
        name: month,
        new: newCustMatch ? parseInt(newCustMatch.count, 10) : 0,
        returning: returningSet ? returningSet.size : 0,
      };
    });

    // --- Sparklines ---
    const monthlyRevenueRaw = await salesOrderRepo.createQueryBuilder("so")
      .select("MONTH(so.created_at)", "month")
      .addSelect("SUM(so.total_amount)", "revenue")
      .where("YEAR(so.created_at) = :year", { year: currentYear })
      .groupBy("MONTH(so.created_at)")
      .getRawMany();

    let cumulativeCustomers = await customerRepo.createQueryBuilder("c")
      .where("YEAR(c.createdAt) < :year", { year: currentYear })
      .getCount();

    let cumulativeActive = await customerRepo.createQueryBuilder("c")
      .where("YEAR(c.createdAt) < :year AND c.status = 'Active'", { year: currentYear })
      .getCount();

    const sparklines = {
      totalCustomers: [] as { value: number }[],
      newThisMonth: [] as { value: number }[],
      activeMembers: [] as { value: number }[],
      totalRevenue: [] as { value: number }[],
    };

    const maxMonth = Math.max(now.getMonth() + 1, 6); // at least 6 months for a nice sparkline
    for (let i = 1; i <= maxMonth; i++) {
      const monthNum = i;
      const newCustMatch = newCustomersRaw.find(r => Number(r.month) === monthNum);
      const newCount = newCustMatch ? parseInt(newCustMatch.count, 10) : 0;
      cumulativeCustomers += newCount;

      const revMatch = monthlyRevenueRaw.find(r => Number(r.month) === monthNum);
      const rev = revMatch ? Number(revMatch.revenue) : 0;

      cumulativeActive += newCount * 0.9; // Approximate active growth

      sparklines.totalCustomers.push({ value: cumulativeCustomers });
      sparklines.newThisMonth.push({ value: newCount });
      sparklines.activeMembers.push({ value: Math.round(cumulativeActive) });
      sparklines.totalRevenue.push({ value: rev });
    }

    // 5. Recent Activity (Fetch real customer events from Notifications & History)
    const notificationRepo = AppDataSource.getRepository(Notification);
    const recentNotifications = await notificationRepo.find({
      order: { createdAt: "DESC" },
      take: 100
    });

    // Only surface activity for customers that still exist (plus explicit deletions).
    const existingCustomers = await customerRepo.find({ select: ["id", "customerName"] });
    const existingIds = new Set(existingCustomers.map((c) => Number(c.id)));
    const customerMap = new Map(existingCustomers.map((c) => [Number(c.id), c.customerName]));
    const customerNameMap = new Map(existingCustomers.map((c) => [c.customerName.toLowerCase().trim(), Number(c.id)]));

    const uniqueActivities: any[] = [];
    const seenKeys = new Set<string>();

    for (const n of recentNotifications) {
      const isCustomer = n.type === "customer" || (n.message && n.message.toLowerCase().includes("customer"));
      if (!isCustomer) continue;

      let metaId = n.meta?.customerId != null ? Number(n.meta.customerId) : n.meta?.entityId != null ? Number(n.meta.entityId) : null;

      const parts = (n.message || "").split(": ");
      let details = n.meta?.identifier || (parts.length > 1 ? parts.slice(1).join(": ") : "");

      if (!metaId && details) {
        const foundId = customerNameMap.get(details.toLowerCase().trim());
        if (foundId) metaId = foundId;
      }

      if (metaId && customerMap.has(metaId)) {
        details = customerMap.get(metaId)!;
      }

      const isDeletedEvent =
        n.meta?.action === "deleted" || (n.message || "").toLowerCase().includes("deleted");

      if (!metaId && !isDeletedEvent) continue;
      if (metaId != null && !existingIds.has(metaId) && !isDeletedEvent) continue;
      if (!details || details === "Customer") continue;

      let actionStr = "Customer Updated";
      if (n.meta?.action === "created" || n.message.includes("Added") || n.message.toLowerCase().includes("created")) actionStr = "New Customer Added";
      if (isDeletedEvent) actionStr = "Customer Deleted";
      if (n.meta?.action === "imported" || n.message.toLowerCase().includes("import")) {
        actionStr = "Customers Imported";
      }

      const dedupKey = `${actionStr.toLowerCase()}:${metaId || details.toLowerCase()}`;
      if (!seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        uniqueActivities.push({
          action: actionStr,
          details: details,
          time: n.createdAt,
          type: "customer",
          customerId: isDeletedEvent ? undefined : (metaId ?? undefined),
        });
      }
      if (uniqueActivities.length >= 5) break;
    }

    if (uniqueActivities.length < 5) {
      const recentCustomers = await customerRepo.find({
        order: { createdAt: "DESC" },
        take: 15
      });

      for (const c of recentCustomers) {
        const dedupKey = `new customer added:${c.id}`;
        if (!seenKeys.has(dedupKey) && !uniqueActivities.some(a => a.customerId === c.id)) {
          seenKeys.add(dedupKey);
          uniqueActivities.push({
            action: "New Customer Added",
            details: c.customerName,
            time: c.createdAt || new Date(),
            type: "customer",
            customerId: c.id
          });
        }
        if (uniqueActivities.length >= 5) break;
      }
      uniqueActivities.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    }

    const timeAgo = (date: any) => {
      if (!date) return "N/A";
      const d = date instanceof Date ? date : new Date(date);
      if (isNaN(d.getTime())) return "N/A";
      const seconds = Math.floor((new Date().getTime() - d.getTime()) / 1000);
      if (seconds < 60) return `Just now`;
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `${minutes} min ago`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}h ago`;
      return `${Math.floor(hours / 24)}d ago`;
    };

    const recentActivity = uniqueActivities.slice(0, 5).map(a => ({
      action: a.action,
      details: a.details,
      time: timeAgo(a.time),
      type: a.type,
      customerId: a.customerId
    }));

    // 6. Today Stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const newCustomerToday = await customerRepo.createQueryBuilder("c")
      .where("c.createdAt >= :today", { today })
      .getCount();

    const activeToday = await customerRepo.createQueryBuilder("c")
      .where("c.updatedAt >= :today", { today })
      .getCount();

    const ordersPlacedToday = await salesOrderRepo.createQueryBuilder("so")
      .where("so.created_at >= :today", { today })
      .getCount();

    return res.json({
      ok: true,
      data: {
        kpis: {
          totalCustomers,
          newThisMonth,
          activeMembers,
          totalRevenue,
          activePercentage: totalCustomers ? Math.round((activeMembers / totalCustomers) * 100) : 0
        },
        kpiChanges,
        sparklines,
        segmentation,
        topCustomers: finalTopCustomers,
        growthChart,
        recentActivity,
        todayStats: {
          newCustomers: newCustomerToday,
          activeNow: activeToday,
          ordersPlaced: ordersPlacedToday
        }
      }
    });

  } catch (error) {
    console.error("❌ Error fetching dashboard stats:", error);
    return res.status(500).json({ ok: false, message: "Failed to fetch dashboard stats" });
  }
};

export const bulkActionCustomers = async (req: Request, res: Response) => {
  try {
    const { ids, action } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ ok: false, message: "No customer IDs provided" });
    }

    const customerRepo = AppDataSource.getRepository(Customer);

    if (action === "delete") {
      const quotationRepo = AppDataSource.getRepository(Quotation);
      const salesOrderRepo = AppDataSource.getRepository(SalesOrder);
      const purchaseOrderRepo = AppDataSource.getRepository(PurchaseOrder);

      let deletedCount = 0;
      const skippedDetails = [];

      for (const id of ids) {
        const qList = await quotationRepo.find({
          where: { customer: { id } },
          select: ["id", "quotation_number"],
        });
        const sList = await salesOrderRepo.find({
          where: { customer: { id } },
          select: ["id", "sales_order_number"],
        });
        const poList = await purchaseOrderRepo.find({
          where: { customerId: id },
          select: ["id", "poNumber"],
        });

        if (qList.length === 0 && sList.length === 0 && poList.length === 0) {
          const c = await customerRepo.findOne({ where: { id } });
          if (c) {
            await customerRepo.remove(c);
            deletedCount++;
            try {
              const notificationRepo = AppDataSource.getRepository(Notification);
              const related = await notificationRepo.find({
                where: { type: "customer" },
                take: 200,
                order: { createdAt: "DESC" },
              });
              const toRemove = related.filter((n) => Number(n.meta?.customerId) === Number(id));
              if (toRemove.length) await notificationRepo.remove(toRemove);
            } catch {
              /* non-fatal */
            }
            const userId = (req as any).userId ? Number((req as any).userId) : null;
            await broadcastDeletionNotification({
              entityName: "Customer",
              identifier: c.customerName || `#${c.id}`,
              userId,
              meta: { customerId: c.id, action: "deleted" },
            });
          }
        } else {
          const c = await customerRepo.findOne({ where: { id }, select: ["id", "customerName"] });
          skippedDetails.push({
            customerId: id,
            customerName: c?.customerName || "Unknown",
            quotations: qList,
            salesOrders: sList,
            purchaseOrders: poList,
          });
        }
      }

      if (skippedDetails.length > 0) {
        return res.json({
          ok: true,
          message: `Deleted ${deletedCount} ${deletedCount === 1 ? "customer" : "customers"}. Skipped ${skippedDetails.length} due to linked Quotations, Sales Orders, or Purchase Orders.`,
          skippedDetails,
        });
      }
      return res.json({
        ok: true,
        message: `Deleted ${deletedCount} ${deletedCount === 1 ? "customer" : "customers"} successfully.`,
      });
    } else {
      const status = action.charAt(0).toUpperCase() + action.slice(1).toLowerCase();
      await customerRepo.createQueryBuilder()
        .update(Customer)
        .set({ status })
        .whereInIds(ids)
        .execute();
      return res.json({ ok: true, message: `Status updated to ${status} for ${ids.length} customers.` });
    }
  } catch (error) {
    console.error("Bulk action error:", error);
    res.status(500).json({ success: false, message: "Server error during bulk action" });
  }
};

export const importCustomers = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    const customerRepo = AppDataSource.getRepository(Customer);
    const notificationRepo = AppDataSource.getRepository(Notification);

    const results: any[] = [];
    const stream = Readable.from(req.file.buffer);

    const pick = (row: Record<string, any>, keys: string[]) => {
      const entries = Object.entries(row || {});
      for (const key of keys) {
        const exact = row[key];
        if (exact != null && String(exact).trim() !== "") return String(exact).trim();
      }
      // Case-insensitive / trimmed header match
      const normalized = new Map(
        entries.map(([k, v]) => [String(k).toLowerCase().replace(/[_\s]+/g, " ").trim(), v])
      );
      for (const key of keys) {
        const v = normalized.get(key.toLowerCase().replace(/[_\s]+/g, " ").trim());
        if (v != null && String(v).trim() !== "") return String(v).trim();
      }
      return "";
    };

    stream
      .pipe(csv({ mapHeaders: ({ header }) => String(header || "").trim() }))
      .on("data", (data) => results.push(data))
      .on("end", async () => {
        try {
          let successCount = 0;
          let errors: string[] = [];

          for (let i = 0; i < results.length; i++) {
            const row = results[i];
            const rowNum = i + 1;

            const name = pick(row, [
              "Customer Name",
              "Name",
              "customerName",
              "customer name",
            ]);
            if (!name) {
              errors.push(`Row ${rowNum}: Missing Customer Name`);
              continue;
            }

            const phone = pick(row, [
              "Contact Number",
              "Contact No",
              "Phone",
              "Phone Number",
              "phoneNo",
              "phone",
            ]);
            const paymentDetails = pick(row, [
              "Payment Details",
              "Payment Terms",
              "paymentTerms",
              "payment details",
            ]);
            const shippingDetails = pick(row, [
              "Shipping Details",
              "Shipping Method",
              "shippingMethod",
              "shipping details",
            ]);
            const shippingAddress = pick(row, [
              "Shipping Address",
              "shippingAddress",
            ]);
            const address = pick(row, [
              "Address",
              "Billing Address",
              "billingAddress",
              "address",
            ]);
            const email = pick(row, ["Email", "emailAddress", "email"]);
            const company = pick(row, ["Company", "company"]);
            const industry = pick(row, ["Industry", "Keyword", "industry"]);

            try {
              // Check for duplicate customer name
              const existingCustomer = await customerRepo.findOne({
                where: { customerName: ILike(name.trim()) }
              });

              if (existingCustomer) {
                errors.push(`Row ${rowNum} (${name}): Customer with this name already exists`);
                continue;
              }

              const newCustomer = new Customer();
              newCustomer.customerName = name;
              newCustomer.customerCode = `CUST-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
              newCustomer.company = company;
              newCustomer.phoneNo = phone || "";
              newCustomer.emailAddress = email;
              newCustomer.industry = industry;
              newCustomer.paymentTerms = paymentDetails;
              newCustomer.shippingMethod = shippingDetails;
              newCustomer.shippingAddress = shippingAddress || (shippingDetails && shippingDetails.length > 40 ? shippingDetails : "");
              newCustomer.billingAddress = address;
              newCustomer.address = address;
              newCustomer.status = "Pending";

              await customerRepo.save(newCustomer);
              successCount++;
            } catch (rowErr: any) {
              errors.push(`Row ${rowNum} (${name}): ${rowErr.message || "Failed to save"}`);
            }
          }

          if (successCount > 0) {
            const actorId = (req as any).userId ? Number((req as any).userId) : undefined;
            const users = await AppDataSource.getRepository(User).find({ select: ["id"] });
            if (users.length) {
              const payloads = users.map((user) =>
                notificationRepo.create({
                  userId: user.id,
                  type: "customer",
                  message: `Bulk Import: ${successCount} pending customers imported`,
                  icon: "📥",
                  meta: { action: "imported", count: successCount, importedBy: actorId },
                })
              );
              await notificationRepo.save(payloads);
            }
          }

          let message = `Successfully imported ${successCount} customers as Draft.`;
          if (errors.length > 0) {
            message += ` Skipped ${errors.length} rows due to errors.`;
          }

          res.json({
            success: true,
            count: successCount,
            message,
            errors: errors.slice(0, 10)
          });
        } catch (err) {
          console.error("Error saving imported customers:", err);
          res.status(500).json({ success: false, message: "Failed to save customers" });
        }
      })
      .on("error", (err) => {
        console.error("CSV parsing error:", err);
        res.status(500).json({ success: false, message: "Error parsing CSV file" });
      });
  } catch (error) {
    console.error("Import error:", error);
    res.status(500).json({ success: false, message: "Internal server error during import" });
  }
};