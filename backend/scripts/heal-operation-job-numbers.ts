/**
 * Re-link scheduling operation jobs to their Production parent and set job_number
 * to {parent}.{sequence} (e.g. 18.1, 18.2).
 *
 * Usage: npm run heal:job-numbers
 */

import { loadEnv } from "../src/config/loadEnv";
import { AppDataSource } from "../src/config/data-source";
import { SalesOrderItemJob } from "../src/entity/SalesOrderItemJob";
import { RoutingService } from "../src/services/routingService";

loadEnv();

async function main() {
  await AppDataSource.initialize();

  const parents = await AppDataSource.getRepository(SalesOrderItemJob).find({
    where: { job_type: "Production" },
    relations: ["item"],
  });

  let healedItems = 0;
  for (const parent of parents) {
    const itemId = parent.item?.id;
    if (!itemId) continue;

    const before = await AppDataSource.getRepository(SalesOrderItemJob).find({
      where: { item: { id: itemId }, job_type: "Scheduling" },
    });
    const opCount = before.filter((j) => j.job_notes?.includes("Operation:")).length;
    if (!opCount) continue;

    await RoutingService.createOperationJobsFromRouting(
      itemId,
      parent.ordered_qty || parent.item?.quantity || 1,
      parent
    );
    healedItems += 1;
    console.log(`✔ SO item ${itemId} — parent job #${parent.job_number || parent.id}, ${opCount} operation(s)`);
  }

  console.log(`\nDone. Processed ${healedItems} sales order line(s) with routing operations.`);
  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
