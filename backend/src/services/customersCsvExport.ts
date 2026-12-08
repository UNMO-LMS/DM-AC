import { AppDataSource } from "../config/data-source";
import { Customer } from "../entity/Customer";

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function buildCustomersCsvContent(): Promise<string> {
  const headers = [
    "Customer Code",
    "Customer Name",
    "Company",
    "Email",
    "Phone",
    "Status",
    "Payment Terms",
    "Shipping Method",
    "Address",
    "Billing Address",
    "Shipping Address",
    "Industry",
    "Tier",
  ];

  if (!AppDataSource.isInitialized) {
    return headers.join(",") + "\n";
  }

  const customers = await AppDataSource.getRepository(Customer)
    .createQueryBuilder("c")
    .orderBy("c.customerName", "ASC")
    .getMany();

  const rows = customers.map((c) =>
    [
      c.customerCode,
      c.customerName,
      c.company || "",
      c.emailAddress || "",
      c.phoneNo || "",
      c.status || "",
      c.paymentTerms || "",
      c.shippingMethod || "",
      c.address || "",
      c.billingAddress || "",
      c.shippingAddress || "",
      c.industry || "",
      c.customerTier || "",
    ]
      .map(csvEscape)
      .join(",")
  );

  return [headers.join(","), ...rows].join("\n");
}

export function formatCustomersCsvDownloadReply(): string {
  return [
    "I can export all customers to CSV for you.",
    "[Click to download Customers CSV](/api/ai/customers-export.csv)",
  ].join("\n");
}
