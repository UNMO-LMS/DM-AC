/**
 * One-off bootstrap for local E2E AI tests (empty mrp_db).
 * Run: npx ts-node tests/bootstrapE2eDb.ts
 */
import "reflect-metadata";
import { DataSource } from "typeorm";
import { AppDataSource } from "../src/config/data-source";
import { User } from "../src/entity/User";
import { Customer } from "../src/entity/Customer";

async function main() {
  const ds = new DataSource({
    ...AppDataSource.options,
    synchronize: true,
    migrations: [],
  });

  await ds.initialize();
  console.log("Schema synchronized.");

  // Production data allows duplicate display names; entity unique is overly strict for E2E duplicates.
  try {
    await ds.query("ALTER TABLE `customers` DROP INDEX `IDX_e2da704219d0812f0ea46ff50b`");
    console.log("Dropped unique index on customerName for duplicate-name test data.");
  } catch {
    // Index may already be absent on imported dumps
  }

  const userRepo = ds.getRepository(User);
  let user = await userRepo.findOne({ where: {}, order: { id: "ASC" } });
  if (!user) {
    user = userRepo.create({
      fullName: "E2E Test User",
      email: "e2e-test@ampracore.local",
      passwordHash: "not-used",
      role: "admin",
      approvalStatus: "approved",
    });
    await userRepo.save(user);
    console.log("Created test user id", user.id);
  } else {
    console.log("Using existing user id", user.id);
  }

  const custRepo = ds.getRepository(Customer);
  const count = await custRepo.count();
  if (count >= 10) {
    console.log(`Customers already seeded (${count}).`);
    await ds.destroy();
    return;
  }

  const seeds: Partial<Customer>[] = [
    {
      customerCode: "CUST-1657",
      customerName: "Amelia Johnson",
      phoneNo: "+44 7700 900123",
      emailAddress: "amelia@test.com",
      shippingMethod: "DHL",
      paymentTerms: "Net 30",
      billingAddress: "1 High St, London, UK",
      shippingAddress: "1 High St, London, UK",
      status: "Active",
      customerTier: "VIP",
      currencyCode: "GBP",
    },
    {
      customerCode: "CUST-2SOFDT",
      customerName: "Amelia Johnson",
      phoneNo: "+44 7700 900456",
      emailAddress: "amelia.j@corp.com",
      shippingMethod: "Royal Mail",
      paymentTerms: "Net 60",
      billingAddress: "2 Park Lane, Manchester, UK",
      shippingAddress: "2 Park Lane, Manchester, UK",
      status: "Active",
      customerTier: "Gold",
      currencyCode: "GBP",
    },
    {
      customerCode: "CUST-1234",
      customerName: "Oliver Smith",
      phoneNo: "+44 7700 900789",
      emailAddress: "oliver@gmail.com",
      shippingMethod: "FedEx",
      paymentTerms: "Net 30",
      billingAddress: "10 Baker St, London, UK",
      shippingAddress: "10 Baker St, London, UK",
      status: "Active",
      customerTier: "Silver",
    },
    {
      customerCode: "CUST-ANSAR",
      customerName: "Ansar",
      phoneNo: "+44 7700 901111",
      emailAddress: "ansar@example.com",
      shippingMethod: "DHL Express",
      paymentTerms: "COD",
      billingAddress: "5 Main Rd, Birmingham, UK",
      shippingAddress: "5 Main Rd, Birmingham, UK",
      status: "Active",
    },
    {
      customerCode: "CUST-JSMITH",
      customerName: "John Smith",
      phoneNo: "+44 7700 902222",
      emailAddress: "john.smith@work.com",
      shippingMethod: "DHL",
      paymentTerms: "Net 15",
      billingAddress: "7 Oak Ave, Leeds, UK",
      shippingAddress: "7 Oak Ave, Leeds, UK",
      status: "Inactive",
      customerTier: "Bronze",
    },
    {
      customerCode: "CUST-ALI",
      customerName: "Ali Test",
      phoneNo: "+92 300 1234567",
      emailAddress: "ali.test@gmail.com",
      shippingMethod: "DHL",
      paymentTerms: "Net 30",
      billingAddress: "Karachi, Pakistan",
      shippingAddress: "Karachi, Pakistan",
      status: "Active",
      industry: "furniture",
    },
    {
      customerCode: "CUST-VIP2",
      customerName: "Metro VIP Ltd",
      phoneNo: "+44 7700 903333",
      emailAddress: "vip@metro.com",
      shippingMethod: "Royal Mail",
      paymentTerms: "Net 30",
      billingAddress: "London, UK",
      shippingAddress: "London, UK",
      status: "Active",
      customerTier: "Platinum",
      creditLimit: 25000,
    },
    {
      customerCode: "CUST-PEND",
      customerName: "Pending Co",
      phoneNo: "+44 7700 904444",
      emailAddress: "pending@co.com",
      shippingMethod: "DHL",
      paymentTerms: "Net 60",
      billingAddress: "Glasgow, UK",
      shippingAddress: "Glasgow, UK",
      status: "Pending",
    },
    {
      customerCode: "CUST-NOEM",
      customerName: "No Email Ltd",
      phoneNo: "+44 7700 905555",
      emailAddress: "",
      shippingMethod: "FedEx",
      paymentTerms: "Net 30",
      billingAddress: "Bristol, UK",
      shippingAddress: "Bristol, UK",
      status: "Active",
    },
    {
      customerCode: "CUST-AERO",
      customerName: "Aero Industries",
      phoneNo: "+44 7700 906666",
      emailAddress: "ops@aero.com",
      shippingMethod: "DHL Express",
      paymentTerms: "Net 30",
      billingAddress: "Cambridge, UK",
      shippingAddress: "Cambridge, UK",
      status: "Active",
      industry: "aerospace",
      customerTier: "Gold",
    },
  ];

  for (const row of seeds) {
    const exists = await custRepo.findOne({ where: { customerCode: row.customerCode! } });
    if (!exists) await custRepo.save(custRepo.create(row));
  }

  console.log(`Seeded customers (total ${await custRepo.count()}).`);
  await ds.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
