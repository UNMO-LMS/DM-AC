export type JobNcrType = "Customer" | "Internal" | "Supplier" | string;

export interface JobNcrFormData {
  id?: number | string;
  raisedByUserId?: number | null;
  ncrNo: string;
  ncrType: JobNcrType;
  rmaSdrNo: string;
  raisedBy: string;
  raisedDate: string; // DD/MM/YYYY
  customerNcrNo: string;
  jobNo: string;
  partDrgNo: string;
  partDescription: string;
  customer: string;
  customerPo: string;
  customerContact: string;
  quantityAffected: string;
  ncClass: string;
  quantityInBatch: string;
  detailedDescription: string;
  containmentActions: string;
  rootCauses: string;
  correctiveActions: string;
  verificationName: string;
  verificationDate: string; // DD/MM/YY
}

export const NCR_TYPE_OPTIONS = ["Customer", "Internal", "Supplier"] as const;

export const NC_CLASS_OPTIONS = [
  "Traceability Defect",
  "Dimensional",
  "Visual / Surface",
  "Material",
  "Machining / Process",
  "Documentation",
  "Packaging / Handling",
  "Other",
] as const;

export function formatNcrDateSlash(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}
