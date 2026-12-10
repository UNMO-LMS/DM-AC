import { AppDataSource } from "../../config/data-source";
import { SalesOrderItemJob } from "../../entity/SalesOrderItemJob";

export type JobDisplayRef = {
  /** Production (parent) job id when available — what the UI shows as Job #. */
  productionJobId: number | null;
  /** Scheduling / operation job row id. */
  operationJobId: number | null;
  /** e.g. "Job 157" */
  jobLabel: string;
  /** e.g. "OP2 · Turning" or empty */
  opLabel: string;
};

function opNameFromNotes(notes?: string | null): string | null {
  if (!notes) return null;
  const m = notes.match(/Operation:\s*(.+?)\s*\(/);
  return m ? m[1].trim() : null;
}

function opSequenceFromNotes(notes?: string | null): number | null {
  if (!notes) return null;
  const m = notes.match(/Sequence:\s*(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Resolve the production Job # the shop floor / notifications should show.
 * Operation (Scheduling) rows often have a different id than the parent Production job
 * (e.g. UI shows Job 157 while assignment.job.id is 158).
 */
export async function resolveJobDisplayRef(
  operationJob?: SalesOrderItemJob | null
): Promise<JobDisplayRef> {
  const operationJobId = operationJob?.id ?? null;
  const notes = operationJob?.job_notes ?? null;
  const seq = opSequenceFromNotes(notes);
  const name = opNameFromNotes(notes);
  const opLabel =
    seq != null || name
      ? `OP${seq != null ? seq : ""}${name ? ` · ${name}` : ""}`.replace(/^OP ·/, "OP ·")
      : "";

  let productionJobId: number | null =
    operationJob?.parentJobId != null ? Number(operationJob.parentJobId) : null;

  if (!productionJobId && operationJob?.job_type === "Production") {
    productionJobId = operationJob.id;
  }

  if (!productionJobId) {
    const itemId =
      (operationJob as any)?.item?.id ??
      (operationJob as any)?.itemId ??
      null;
    if (itemId) {
      const prod = await AppDataSource.getRepository(SalesOrderItemJob).findOne({
        where: { item: { id: Number(itemId) }, job_type: "Production" as any },
        select: ["id"],
      });
      productionJobId = prod?.id ?? null;
    }
  }

  const displayId = productionJobId ?? operationJobId;
  return {
    productionJobId,
    operationJobId,
    jobLabel: displayId != null ? `Job ${displayId}` : "Job",
    opLabel,
  };
}
