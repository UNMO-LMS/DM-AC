import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { SalesOrder } from "../../entity/SalesOrder";
import { SalesOrderItem } from "../../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";

export type DimensionalIntegrationFixture = {
  jobId: number;
  salesOrderId: number;
  salesOrderItemId: number;
  salesOrderItemJobId: number;
};

/** Creates an isolated SO → line → job chain for dimensional integration tests. */
export async function createDimensionalIntegrationTestJob(): Promise<DimensionalIntegrationFixture> {
  const stamp = `DIM-INT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const soRepo = AppDataSource.getRepository(SalesOrder);
  const so = await soRepo.save(
    soRepo.create({
      sales_order_number: stamp,
      customer_name: "Dimensional integration test",
      customer_phone: "",
      customer_email: "dim-int@test.invalid",
      customer_address: "",
      customer_contact: "",
      shipping_method: "None",
      payment_terms: "N/A",
      customer_po: "",
      customer_notes: "",
      status: "Active",
      priority: "Normal",
      payment_status: "Pending",
      shipped_status: "Not Shipped",
      currency_code: "USD",
      customer_tier: "",
      sales_person: "",
      subtotal: 0,
      tax_amount: 0,
      total_amount: 0,
      shipping_cost: 0,
      certifications_charge: 0,
    })
  );

  const lineRepo = AppDataSource.getRepository(SalesOrderItem);
  const line = await lineRepo.save(
    lineRepo.create({
      salesOrder: so,
      itemTitle: `Dimensional integration line ${stamp}`,
      itemSubtitle: null,
      price: 0,
      quantity: 1,
      total: 0,
    })
  );

  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const job = await jobRepo.save(
    jobRepo.create({
      item: line,
      job_number: stamp,
      status: "Active",
      job_type: "Production",
      ordered_qty: 1,
    })
  );

  return {
    jobId: job.id,
    salesOrderId: so.id,
    salesOrderItemId: line.id,
    salesOrderItemJobId: job.id,
  };
}

export async function removeDimensionalIntegrationTestJob(fixture: DimensionalIntegrationFixture): Promise<void> {
  const planRepo = AppDataSource.getRepository(JobDimensionalPlan);
  const plan = await planRepo.findOne({ where: { salesOrderItemJobId: fixture.jobId } });
  if (plan) await planRepo.remove(plan);

  await AppDataSource.getRepository(SalesOrderItemJob).delete({ id: fixture.salesOrderItemJobId });

  const lineRepo = AppDataSource.getRepository(SalesOrderItem);
  const line = await lineRepo.findOne({ where: { id: fixture.salesOrderItemId } });
  if (line) await lineRepo.remove(line);

  const soRepo = AppDataSource.getRepository(SalesOrder);
  const so = await soRepo.findOne({ where: { id: fixture.salesOrderId } });
  if (so) await soRepo.remove(so);
}
