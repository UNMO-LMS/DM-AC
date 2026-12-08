/**
 * Seeds demo customers so the Segmentation donut shows Active, Premium, New, and Inactive.
 * Safe to re-run — upserts by customerCode.
 *
 * Usage: node scripts/seed-customer-segmentation-demo.js
 */
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      dotenv.config({ path: fullPath });
      return;
    }
  }
  dotenv.config();
}

const DEMO_CUSTOMERS = [
  {
    code: "CUST-DEMO-INACT",
    name: "Demo Inactive Corp",
    phone: "+1-555-0101",
    email: "inactive.demo@example.com",
    status: "Inactive",
    industry: "Manufacturing",
    createdAt: "2024-06-15 10:00:00",
  },
  {
    code: "CUST-DEMO-NEW",
    name: "Demo New Customer Ltd",
    phone: "+1-555-0102",
    email: "new.demo@example.com",
    status: "Active",
    industry: "Procurement",
    createdAt: null, // current timestamp = this month
  },
  {
    code: "CUST-DEMO-PREM",
    name: "Demo Premium Industries",
    phone: "+1-555-0103",
    email: "premium.demo@example.com",
    status: "Active",
    industry: "Aerospace",
    createdAt: "2024-09-01 09:00:00",
    premiumOrderAmount: 18500,
  },
  {
    code: "CUST-DEMO-ACT",
    name: "Demo Active Trading Co",
    phone: "+1-555-0104",
    email: "active.demo@example.com",
    status: "Active",
    industry: "Retail",
    createdAt: "2024-08-10 11:30:00",
  },
];

async function upsertCustomer(conn, demo) {
  const [existing] = await conn.execute(
    "SELECT id FROM customers WHERE customerCode = ? LIMIT 1",
    [demo.code]
  );

  const createdAt = demo.createdAt || new Date();
  const fields = {
    customerName: demo.name,
    phoneNo: demo.phone,
    emailAddress: demo.email,
    status: demo.status,
    industry: demo.industry,
    paymentTerms: "Net 30",
    shippingMethod: "FedEx Priority",
    address: "100 Demo Street, Sample City",
    createdAt,
    updatedAt: new Date(),
  };

  if (existing.length) {
    const id = existing[0].id;
    await conn.execute(
      `UPDATE customers SET
        customerName = ?, phoneNo = ?, emailAddress = ?, status = ?, industry = ?,
        paymentTerms = ?, shippingMethod = ?, address = ?,
        createdAt = ?, updatedAt = ?
      WHERE id = ?`,
      [
        fields.customerName,
        fields.phoneNo,
        fields.emailAddress,
        fields.status,
        fields.industry,
        fields.paymentTerms,
        fields.shippingMethod,
        fields.address,
        fields.createdAt,
        fields.updatedAt,
        id,
      ]
    );
    return id;
  }

  const [result] = await conn.execute(
    `INSERT INTO customers (
      customerCode, customerName, phoneNo, emailAddress, status, industry,
      paymentTerms, shippingMethod, address, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      demo.code,
      fields.customerName,
      fields.phoneNo,
      fields.emailAddress,
      fields.status,
      fields.industry,
      fields.paymentTerms,
      fields.shippingMethod,
      fields.address,
      fields.createdAt,
      fields.updatedAt,
    ]
  );
  return result.insertId;
}

async function upsertPremiumOrder(conn, customerId, customerName, amount) {
  const orderNumber = "SO-DEMO-PREM-001";
  const [existing] = await conn.execute(
    "SELECT id FROM sales_orders WHERE sales_order_number = ? LIMIT 1",
    [orderNumber]
  );

  if (existing.length) {
    await conn.execute(
      `UPDATE sales_orders SET customer_id = ?, customer_name = ?, total_amount = ?, subtotal = ?, updated_at = NOW()
       WHERE sales_order_number = ?`,
      [customerId, customerName, amount, amount, orderNumber]
    );
    return;
  }

  await conn.execute(
    `INSERT INTO sales_orders (
      sales_order_number, customer_id, customer_name, customer_phone, status,
      subtotal, tax_amount, total_amount, include_tax, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, NOW(), NOW())`,
    [orderNumber, customerId, customerName, "+1-555-0103", "Completed", amount, amount]
  );
}

async function main() {
  loadEnv();

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "mrp_db",
  });

  console.log("Seeding customer segmentation demo records...\n");

  for (const demo of DEMO_CUSTOMERS) {
    const id = await upsertCustomer(conn, demo);
    console.log(`✔ ${demo.name} (${demo.status}) → id ${id}`);

    if (demo.premiumOrderAmount) {
      await upsertPremiumOrder(conn, id, demo.name, demo.premiumOrderAmount);
      console.log(`  ↳ Premium sales order $${demo.premiumOrderAmount.toLocaleString()}`);
    }
  }

  const [rows] = await conn.execute(`
    SELECT status, COUNT(*) AS cnt FROM customers
    WHERE customerCode LIKE 'CUST-DEMO-%'
    GROUP BY status
  `);
  console.log("\nDemo customer summary:");
  for (const row of rows) {
    console.log(`  ${row.status}: ${row.cnt}`);
  }

  await conn.end();
  console.log("\nDone. Refresh the Customer page to see the Segmentation chart.");
}

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
