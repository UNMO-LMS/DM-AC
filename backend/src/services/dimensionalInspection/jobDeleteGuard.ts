import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";

/**
 * Returns a user-facing message when the job cannot be deleted because finalized
 * dimensional inspection versions exist (quality records).
 */
export async function getDimensionalJobDeleteBlockMessage(
  salesOrderItemJobId: number
): Promise<string | null> {
  const planRepo = AppDataSource.getRepository(JobDimensionalPlan);
  const plan = await planRepo.findOne({ where: { salesOrderItemJobId } });
  if (!plan) return null;

  const versionRepo = AppDataSource.getRepository(JobDimensionalPlanVersion);
  const finalCount = await versionRepo.count({
    where: { planId: plan.id, status: "final" },
  });
  if (finalCount === 0) return null;

  return `This job cannot be deleted because it has ${finalCount} finalized dimensional inspection version(s). Quality records must be retained.`;
}
