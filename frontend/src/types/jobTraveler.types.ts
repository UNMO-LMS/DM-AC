export type JobTravelerOperation = {
  sequence: number;
  name: string;
  detail: string;
  notes: string | null;
  setupTimeHms: string;
  laborTimeHms: string;
  setupMinutes: number;
  laborMinutes: number;
  firstOffRequired?: boolean;
};

export type JobTravelerMaterial = {
  tag: string;
  resourceGroup: string;
  itemCode: string;
  title: string;
  description: string;
  inventoryStatus: string;
  totalQty: string;
  perUnitQty: string;
};

export type JobTravelerData = {
  jobId: number;
  jobNumber: string;
  salesOrderId: number | null;
  salesOrderNumber: string | null;
  customerName: string;
  customerPo: string;
  linkedPurchaseOrders: string;
  productionDueDate: string;
  priority: string;
  quantity: number;
  quantityUom: string;
  itemCode: string;
  itemTitle: string;
  itemDescription: string;
  itemNote: string;
  materials: JobTravelerMaterial[];
  material: JobTravelerMaterial | null;
  operations: JobTravelerOperation[];
  qrUrl: string;
  generatedAt: string;
};
