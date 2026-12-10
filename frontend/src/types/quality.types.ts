export interface QualityInspection {
  id: number;
  inspectionNumber: string;
  inspectionType: string;
  status: string;
  priority?: string;
  inspectorName?: string;
  inspectionDate?: string;
  scheduledDate?: string | null;
  completionDate?: string | null;
  relatedPurchaseOrderId?: number | null;
  relatedJobId?: number | null;
  relatedSalesOrderId?: number | null;
  relatedItemId?: number | null;
  itemNumber?: string;
  itemDescription?: string | null;
  batchNumber?: string | null;
  lotNumber?: string | null;
  quantityInspected?: number;
  quantityPassed?: number;
  quantityFailed?: number;
  overallResult?: string | null;
  notes?: string | null;
  recommendations?: string | null;
  correctiveActions?: string | null;
  attachments?: string[];
  relatedDocument?: { type: string; id: number; number: string } | null;
  inspected_by_user_name?: string | null;
  checklistItems?: QualityChecklistItem[];
  tests?: QualityTest[];
  nonConformances?: QualityNcr[];
  createdAt?: string;
}

export interface QualityChecklistItem {
  id?: number;
  checklistItemName: string;
  checklistItemType?: string;
  requirement?: string | null;
  result?: string | null;
  passed?: boolean;
  notes?: string | null;
}

export interface QualityTest {
  id?: number;
  testName: string;
  testType?: string | null;
  specification?: string | null;
  measuredValue?: string | null;
  unit?: string | null;
  tolerance?: string | null;
  result?: string | null;
  notes?: string | null;
}

export interface QualityNcr {
  id?: number;
  defectType: string;
  defectDescription: string;
  defectLocation?: string | null;
  quantityAffected?: number;
  status?: string;
}

export interface QualitySummary {
  total: number;
  pending: number;
  inProgress: number;
  passed: number;
  failed: number;
}

export interface QualityInspectionPayload {
  inspection_number?: string;
  inspection_type: string;
  status: string;
  priority?: string;
  inspector_name: string;
  inspection_date?: string;
  scheduled_date?: string | null;
  related_purchase_order_id?: number | null;
  related_job_id?: number | null;
  related_sales_order_id?: number | null;
  related_item_id?: number | null;
  item_number?: string;
  item_description?: string;
  batch_number?: string | null;
  lot_number?: string | null;
  quantity_inspected?: number;
  quantity_passed?: number;
  quantity_failed?: number;
  sample_size?: number;
  sample_method?: string | null;
  overall_result?: string | null;
  defect_count?: number;
  critical_defects?: number;
  major_defects?: number;
  minor_defects?: number;
  notes?: string;
  recommendations?: string | null;
  corrective_actions?: string | null;
  attachments?: any[] | null;
  checklist_items?: QualityChecklistItem[];
  tests?: QualityTest[];
  non_conformances?: QualityNcr[];
}
