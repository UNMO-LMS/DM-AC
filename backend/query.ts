import { AppDataSource } from "./src/config/data-source";

async function run() {
  await AppDataSource.initialize();
  const res = await AppDataSource.query("SELECT id, job_number, is_fully_subcontracted, vendor_id, status, job_type FROM sales_order_item_jobs WHERE id = 447 OR parent_job_id = 447");
  console.log(JSON.stringify(res, null, 2));
  process.exit(0);
}
run();
