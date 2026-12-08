import { RoutingService } from "../services/routingService";

/**
 * Prefix for operation job numbers (178.1, 178.2).
 * Matches Job Details / routing tab: users see the production job row id (e.g. 178), not the
 * optional global job_number counter (e.g. 3054).
 */
export function productionJobOperationPrefix(parent: { id: number; job_number?: string | null }): string {
  return parent.job_number || String(parent.id);
}

/** Production job reference for display — prefer database id (same as formatProductionJobId). */
export function formatProductionJobRef(opts: {
  id?: number | null;
  jobNumber?: string | null;
}): string {
  const id = Number(opts.id);
  if (Number.isFinite(id) && id > 0) return String(id);

  const raw = String(opts.jobNumber || "").trim();
  const dotted = raw.match(/^#?(\d+)\.[\d.]+$/);
  if (dotted) return dotted[1];
  const plain = raw.replace(/^#/, "");
  if (plain && /^\d+$/.test(plain)) return plain;
  return "?";
}

/**
 * Match Job Routing tab: "Job 178 · OP2" — never the scheduling row id (e.g. 197).
 */
export function buildOperationJobDisplayLabel(
  opJob: {
    id?: number;
    job_number?: string | null;
    job_notes?: string | null;
    parent_job_id?: number | null;
  },
  productionParent?: { id: number; job_number?: string | null } | null
): string {
  const dotted = opJob.job_number?.trim().match(/^(\d+)\.([\d.]+)$/);
  const seqStr = dotted ? dotted[2] : null;
  const seq =
    RoutingService.extractSequenceFromNotes(opJob.job_notes) ?? seqStr;

  const parentRef = productionParent
    ? formatProductionJobRef({ id: productionParent.id, jobNumber: productionParent.job_number })
    : dotted
      ? dotted[1]
      : null;

  if (parentRef && seq) return `Job ${parentRef} · OP${seq}`;
  if (productionParent && seq) {
    return `Job ${productionJobOperationPrefix(productionParent)} · OP${seq}`;
  }
  if (dotted) return `Job ${dotted[1]} · OP${dotted[2]}`;
  if (opJob.job_number?.trim()) return `Job ${opJob.job_number.trim()}`;
  if (parentRef) return `Job ${parentRef}`;
  return `Job ${opJob.id ?? "?"}`;
}
