import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { ILike } from "typeorm";

export interface CustomerAiWritePayload {
  customerName?: string;
  phoneNo?: string;
  emailAddress?: string;
  shippingMethod?: string;
  billingAddress?: string;
  shippingAddress?: string;
  address?: string;
  paymentTerms?: string;
  notes?: string;
  industry?: string;
  currencyCode?: string;
  customerTier?: string;
  creditLimit?: number | null;
  company?: string;
  status?: string;
}

function normalizeName(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export async function createCustomerViaAi(
  payload: CustomerAiWritePayload,
  actorUserId?: number
): Promise<{ ok: true; customer: Customer } | { ok: false; message: string }> {
  if (!AppDataSource.isInitialized) {
    return { ok: false, message: "Database is not available." };
  }

  const customerName = normalizeName(payload.customerName);
  const phoneNo = String(payload.phoneNo ?? "").trim();
  const emailAddress = String(payload.emailAddress ?? "").trim();
  const shippingMethod = String(payload.shippingMethod ?? "").trim();
  const billingAddress = String(payload.billingAddress ?? "").trim();
  const shippingAddress = String(payload.shippingAddress ?? "").trim();

  if (!customerName || !phoneNo || !emailAddress || !shippingMethod || !billingAddress || !shippingAddress) {
    return {
      ok: false,
      message: "Missing required fields. Name, phone, email, shipping method, billing address, and shipping address are all required.",
    };
  }

  const repo = AppDataSource.getRepository(Customer);
  const existing = await repo.findOne({ where: { customerName: ILike(customerName) } });
  if (existing) {
    return {
      ok: false,
      message: `A customer named "${customerName}" already exists.`,
    };
  }

  const customer = repo.create({
    customerName,
    phoneNo,
    emailAddress,
    shippingMethod,
    billingAddress,
    shippingAddress,
    address: payload.address?.trim() || billingAddress,
    paymentTerms: payload.paymentTerms?.trim() || null,
    notes: payload.notes?.trim() || null,
    industry: payload.industry?.trim() || null,
    currencyCode: payload.currencyCode?.trim() || null,
    customerTier: payload.customerTier?.trim() || null,
    creditLimit: payload.creditLimit != null ? Number(payload.creditLimit) : null,
    company: payload.company?.trim() || null,
    status: payload.status?.trim() || "Pending",
    customerCode: `CUST-${Math.floor(1000 + Math.random() * 9000)}`,
  });

  await repo.save(customer);
  void actorUserId;
  return { ok: true, customer };
}

export async function updateCustomerViaAi(
  customerId: number,
  updates: CustomerAiWritePayload
): Promise<{ ok: true; customer: Customer } | { ok: false; message: string }> {
  if (!AppDataSource.isInitialized) {
    return { ok: false, message: "Database is not available." };
  }
  const repo = AppDataSource.getRepository(Customer);
  const customer = await repo.findOne({ where: { id: customerId } });
  if (!customer) return { ok: false, message: "Customer not found." };

  const map: Array<[keyof CustomerAiWritePayload, keyof Customer]> = [
    ["customerName", "customerName"],
    ["phoneNo", "phoneNo"],
    ["emailAddress", "emailAddress"],
    ["shippingMethod", "shippingMethod"],
    ["billingAddress", "billingAddress"],
    ["shippingAddress", "shippingAddress"],
    ["address", "address"],
    ["paymentTerms", "paymentTerms"],
    ["notes", "notes"],
    ["industry", "industry"],
    ["currencyCode", "currencyCode"],
    ["customerTier", "customerTier"],
    ["company", "company"],
    ["status", "status"],
  ];

  for (const [from, to] of map) {
    const v = updates[from];
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      (customer as any)[to] = String(v).trim();
    }
  }
  if (updates.creditLimit !== undefined) {
    customer.creditLimit = updates.creditLimit == null ? null : Number(updates.creditLimit);
  }

  await repo.save(customer);
  return { ok: true, customer };
}

export async function deleteCustomerViaAi(
  customerId: number
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!AppDataSource.isInitialized) {
    return { ok: false, message: "Database is not available." };
  }
  const repo = AppDataSource.getRepository(Customer);
  const customer = await repo.findOne({ where: { id: customerId } });
  if (!customer) return { ok: false, message: "Customer not found." };

  const quotationCount = await AppDataSource.getRepository(Quotation).count({
    where: { customer: { id: customerId } },
  });
  const salesOrderCount = await AppDataSource.getRepository(SalesOrder).count({
    where: { customer: { id: customerId } },
  });
  const purchaseOrderCount = await AppDataSource.getRepository(PurchaseOrder).count({
    where: { customerId },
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
    return {
      ok: false,
      message: `This customer has ${linkedLabel}. Please delete or reassign those records before deleting the customer.`,
    };
  }

  await repo.remove(customer);
  return { ok: true };
}

export async function resolveCustomerIdByName(
  name: string
): Promise<{ id: number; name: string } | { ambiguous: Customer[] } | null> {
  if (!AppDataSource.isInitialized) return null;
  const repo = AppDataSource.getRepository(Customer);
  const needle = normalizeName(name);
  if (!needle) return null;
  const matches = await repo
    .createQueryBuilder("c")
    .where("LOWER(c.customerName) = LOWER(:n) OR LOWER(c.company) = LOWER(:n)", { n: needle })
    .getMany();
  if (!matches.length) {
    const fuzzy = await repo
      .createQueryBuilder("c")
      .where("c.customerName LIKE :t OR c.company LIKE :t", { t: `%${needle}%` })
      .take(5)
      .getMany();
    if (fuzzy.length === 1) return { id: fuzzy[0].id, name: fuzzy[0].customerName };
    if (fuzzy.length > 1) return { ambiguous: fuzzy };
    return null;
  }
  if (matches.length === 1) return { id: matches[0].id, name: matches[0].customerName };
  return { ambiguous: matches };
}
