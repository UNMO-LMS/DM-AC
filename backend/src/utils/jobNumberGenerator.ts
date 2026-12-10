import { EntityManager } from "typeorm";
import { allocateNextProductionJobNumber } from "./sequenceGenerator";

/**
 * Generates the next sequential job number for Production jobs.
 * This runs with an in-process mutex and existence validation to prevent duplicate assignments.
 * Only integer job numbers (e.g. "400") are considered in the sequence,
 * ignoring sub-operations (e.g. "400.1").
 */
export async function generateNextProductionJobNumber(manager: EntityManager): Promise<string> {
  return await allocateNextProductionJobNumber(manager);
}
