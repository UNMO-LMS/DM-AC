import type { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobNcr } from "../entity/JobNcr";

const NCR_NUMBER_FLOOR = 26000;

export async function allocateNextJobNcrNumber(manager?: EntityManager): Promise<string> {
  const repo = manager ? manager.getRepository(JobNcr) : AppDataSource.getRepository(JobNcr);
  const raw = await repo
    .createQueryBuilder("n")
    .select("MAX(CAST(n.ncr_no AS UNSIGNED))", "maxNo")
    .getRawOne<{ maxNo: string | null }>();
  const max = Math.max(NCR_NUMBER_FLOOR, Number(raw?.maxNo) || 0);
  return String(max + 1);
}

export function serializeJobNcr(row: JobNcr) {
  return {
    id: row.id,
    jobId: row.jobId,
    ncrNo: row.ncrNo,
    ncrType: row.ncrType,
    rmaSdrNo: row.rmaSdrNo,
    raisedBy: row.raisedBy,
    raisedByUserId: row.raisedByUserId,
    raisedDate: row.raisedDate,
    customerNcrNo: row.customerNcrNo,
    jobNo: row.jobNo,
    partDrgNo: row.partDrgNo,
    partDescription: row.partDescription,
    customer: row.customer,
    customerPo: row.customerPo,
    customerContact: row.customerContact,
    quantityAffected: row.quantityAffected,
    ncClass: row.ncClass,
    quantityInBatch: row.quantityInBatch,
    detailedDescription: row.detailedDescription,
    containmentActions: row.containmentActions,
    rootCauses: row.rootCauses,
    correctiveActions: row.correctiveActions,
    verificationName: row.verificationName,
    verificationDate: row.verificationDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

type BodyFields = {
  ncrType?: string;
  rmaSdrNo?: string;
  raisedBy?: string;
  raisedDate?: string;
  customerNcrNo?: string;
  jobNo?: string;
  partDrgNo?: string;
  partDescription?: string;
  customer?: string;
  customerPo?: string;
  customerContact?: string;
  quantityAffected?: string;
  ncClass?: string;
  quantityInBatch?: string;
  detailedDescription?: string;
  containmentActions?: string;
  rootCauses?: string;
  correctiveActions?: string;
  verificationName?: string;
  verificationDate?: string;
};

function pickStr(body: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = body[k];
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (s !== "") return s;
  }
  return undefined;
}

export function jobNcrFieldsFromBody(body: Record<string, unknown>): BodyFields {
  return {
    ncrType: pickStr(body, "ncrType", "ncr_type"),
    rmaSdrNo: pickStr(body, "rmaSdrNo", "rma_sdr_no"),
    raisedBy: pickStr(body, "raisedBy", "raised_by"),
    raisedDate: pickStr(body, "raisedDate", "raised_date"),
    customerNcrNo: pickStr(body, "customerNcrNo", "customer_ncr_no"),
    jobNo: pickStr(body, "jobNo", "job_no"),
    partDrgNo: pickStr(body, "partDrgNo", "part_drg_no"),
    partDescription: pickStr(body, "partDescription", "part_description"),
    customer: pickStr(body, "customer"),
    customerPo: pickStr(body, "customerPo", "customer_po"),
    customerContact: pickStr(body, "customerContact", "customer_contact"),
    quantityAffected: pickStr(body, "quantityAffected", "quantity_affected"),
    ncClass: pickStr(body, "ncClass", "nc_class"),
    quantityInBatch: pickStr(body, "quantityInBatch", "quantity_in_batch"),
    detailedDescription: pickStr(body, "detailedDescription", "detailed_description"),
    containmentActions: pickStr(body, "containmentActions", "containment_actions"),
    rootCauses: pickStr(body, "rootCauses", "root_causes"),
    correctiveActions: pickStr(body, "correctiveActions", "corrective_actions"),
    verificationName: pickStr(body, "verificationName", "verification_name"),
    verificationDate: pickStr(body, "verificationDate", "verification_date"),
  };
}

export function applyJobNcrFields(target: JobNcr, fields: BodyFields) {
  if (fields.ncrType !== undefined) target.ncrType = fields.ncrType;
  if (fields.rmaSdrNo !== undefined) target.rmaSdrNo = fields.rmaSdrNo;
  if (fields.raisedBy !== undefined) target.raisedBy = fields.raisedBy;
  if (fields.raisedDate !== undefined) target.raisedDate = fields.raisedDate;
  if (fields.customerNcrNo !== undefined) target.customerNcrNo = fields.customerNcrNo;
  if (fields.jobNo !== undefined) target.jobNo = fields.jobNo;
  if (fields.partDrgNo !== undefined) target.partDrgNo = fields.partDrgNo;
  if (fields.partDescription !== undefined) target.partDescription = fields.partDescription;
  if (fields.customer !== undefined) target.customer = fields.customer;
  if (fields.customerPo !== undefined) target.customerPo = fields.customerPo;
  if (fields.customerContact !== undefined) target.customerContact = fields.customerContact;
  if (fields.quantityAffected !== undefined) target.quantityAffected = fields.quantityAffected;
  if (fields.ncClass !== undefined) target.ncClass = fields.ncClass;
  if (fields.quantityInBatch !== undefined) target.quantityInBatch = fields.quantityInBatch;
  if (fields.detailedDescription !== undefined) target.detailedDescription = fields.detailedDescription;
  if (fields.containmentActions !== undefined) target.containmentActions = fields.containmentActions;
  if (fields.rootCauses !== undefined) target.rootCauses = fields.rootCauses;
  if (fields.correctiveActions !== undefined) target.correctiveActions = fields.correctiveActions;
  if (fields.verificationName !== undefined) target.verificationName = fields.verificationName;
  if (fields.verificationDate !== undefined) target.verificationDate = fields.verificationDate;
}