/**
 * Contract between Job module and Purchase Planning.
 * Purchase Planning must consume this shape — never re-derive free-issue / subcontract rules.
 */
export type PurchasableMaterialSourceType = "buy" | "make" | "subcontract";

export interface PurchasableMaterialRequirement {
  itemId: number;
  quantity: number;
  /** When true the job has partial subcontracting — quantities may need manual review. */
  needsManualReview?: boolean;
  sourceType?: PurchasableMaterialSourceType;
}

export interface FreeIssueMaterialLine {
  itemId: number;
  quantity: number;
  /** Customer-supplied — tracked for visibility, never purchased. */
  sourceType: "free_issue";
}
