import type { JobNcrFormData } from "../types/ncr.types";

export type JobNcrSummary = JobNcrFormData & {
  id: number;
  jobId?: number;
  raisedByUserId?: number | null;
  createdAt?: string;
  updatedAt?: string;
};

export function jobNcrFromApi(row: Record<string, unknown>): JobNcrFormData & { raisedByUserId?: number | null } {
  return {
    id: row.id as number,
    raisedByUserId: (row.raisedByUserId ?? row.raised_by_user_id ?? null) as number | null,
    ncrNo: String(row.ncrNo ?? row.ncr_no ?? ""),
    ncrType: String(row.ncrType ?? row.ncr_type ?? "Internal"),
    rmaSdrNo: String(row.rmaSdrNo ?? row.rma_sdr_no ?? ""),
    raisedBy: String(row.raisedBy ?? row.raised_by ?? ""),
    raisedDate: String(row.raisedDate ?? row.raised_date ?? ""),
    customerNcrNo: String(row.customerNcrNo ?? row.customer_ncr_no ?? ""),
    jobNo: String(row.jobNo ?? row.job_no ?? ""),
    partDrgNo: String(row.partDrgNo ?? row.part_drg_no ?? ""),
    partDescription: String(row.partDescription ?? row.part_description ?? ""),
    customer: String(row.customer ?? ""),
    customerPo: String(row.customerPo ?? row.customer_po ?? ""),
    customerContact: String(row.customerContact ?? row.customer_contact ?? ""),
    quantityAffected: String(row.quantityAffected ?? row.quantity_affected ?? ""),
    ncClass: String(row.ncClass ?? row.nc_class ?? ""),
    quantityInBatch: String(row.quantityInBatch ?? row.quantity_in_batch ?? ""),
    detailedDescription: String(row.detailedDescription ?? row.detailed_description ?? ""),
    containmentActions: String(row.containmentActions ?? row.containment_actions ?? ""),
    rootCauses: String(row.rootCauses ?? row.root_causes ?? ""),
    correctiveActions: String(row.correctiveActions ?? row.corrective_actions ?? ""),
    verificationName: String(row.verificationName ?? row.verification_name ?? ""),
    verificationDate: String(row.verificationDate ?? row.verification_date ?? ""),
  };
}

export function jobNcrToApiPayload(form: JobNcrFormData): Record<string, string> {
  return {
    ncrType: form.ncrType,
    rmaSdrNo: form.rmaSdrNo,
    raisedBy: form.raisedBy,
    raisedDate: form.raisedDate,
    customerNcrNo: form.customerNcrNo,
    jobNo: form.jobNo,
    partDrgNo: form.partDrgNo,
    partDescription: form.partDescription,
    customer: form.customer,
    customerPo: form.customerPo,
    customerContact: form.customerContact,
    quantityAffected: form.quantityAffected,
    ncClass: form.ncClass,
    quantityInBatch: form.quantityInBatch,
    detailedDescription: form.detailedDescription,
    containmentActions: form.containmentActions,
    rootCauses: form.rootCauses,
    correctiveActions: form.correctiveActions,
    verificationName: form.verificationName,
    verificationDate: form.verificationDate,
  };
}