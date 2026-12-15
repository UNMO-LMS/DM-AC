export type ContractProgressSectionKey =
  | "commercial"
  | "production"
  | "quality"
  | "supply_chain"
  | "final_approval";

export type ContractProgressSectionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "on_hold";

export interface ContractSectionProgressItem {
  key: ContractProgressSectionKey;
  label: string;
  status: ContractProgressSectionStatus;
  reviewedBy: string | null;
}

export interface ContractSectionProgress {
  completed: number;
  total: number;
  sections: ContractSectionProgressItem[];
}

export interface ContractProgressContractInput {
  status?: string | null;
  cancellation?: string | null;
  approvedBy?: string | null;
  finalApprovalDate?: string | Date | null;
  sectionWorkflowStates?: Record<string, unknown> | string | null;
}

export interface ContractProgressReviewInput {
  isCompleted?: string | null;
  reviewedBy?: string | null;
}

export interface ContractProgressReviewsInput {
  commercial?: ContractProgressReviewInput | null;
  production?: ContractProgressReviewInput | null;
  quality?: ContractProgressReviewInput | null;
  supplyChain?: ContractProgressReviewInput | null;
}

const CORE_SECTIONS: ReadonlyArray<{
  key: Exclude<ContractProgressSectionKey, "final_approval">;
  reviewKey: keyof ContractProgressReviewsInput;
  label: string;
}> = [
  { key: "commercial", reviewKey: "commercial", label: "Commercial Review" },
  { key: "production", reviewKey: "production", label: "Production Review" },
  { key: "quality", reviewKey: "quality", label: "Quality Review" },
  { key: "supply_chain", reviewKey: "supplyChain", label: "Supply Chain Review" },
];

function parseWorkflowStates(
  raw: Record<string, unknown> | string | null | undefined
): Record<string, string> {
  if (!raw) return {};
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string") {
      out[k] = v;
    }
  }
  return out;
}

function cleanReviewer(name?: string | null): string | null {
  const trimmed = String(name ?? "").trim();
  return trimmed ? trimmed : null;
}

/**
 * Computes completion counts and per-section status across the 5 required
 * Contract Review sections (Commercial, Production, Quality, Supply Chain, Final Approval).
 */
export function buildContractSectionProgress(
  contract: ContractProgressContractInput,
  reviews: ContractProgressReviewsInput = {}
): ContractSectionProgress {
  const savedStates = parseWorkflowStates(contract.sectionWorkflowStates);
  const isContractRejectedOverall =
    String(contract.status || "").trim().toLowerCase() === "rejected" ||
    String(contract.cancellation || "").trim().toLowerCase() === "yes";

  const hasExplicitCoreRejection = CORE_SECTIONS.some(
    ({ key }) => savedStates[key] === "rejected"
  );

  const sections: ContractSectionProgressItem[] = CORE_SECTIONS.map(
    ({ key, reviewKey, label }) => {
      const review = reviews[reviewKey];
      const saved = savedStates[key];
      let status: ContractProgressSectionStatus = "pending";

      if (saved === "rejected") {
        status = "rejected";
      } else if (saved === "on_hold") {
        status = "on_hold";
      } else if (review?.isCompleted === "Yes" || saved === "approved") {
        status = "approved";
      } else if (
        isContractRejectedOverall &&
        !hasExplicitCoreRejection &&
        review?.isCompleted === "No"
      ) {
        status = "rejected";
      }

      return {
        key,
        label,
        status,
        reviewedBy: cleanReviewer(review?.reviewedBy),
      };
    }
  );

  const finalSaved = savedStates.final_approval;
  const hasFinalApproval = Boolean(
    cleanReviewer(contract.approvedBy) && contract.finalApprovalDate
  );
  let finalStatus: ContractProgressSectionStatus = "pending";
  if (finalSaved === "rejected") {
    finalStatus = "rejected";
  } else if (finalSaved === "on_hold") {
    finalStatus = "on_hold";
  } else if (hasFinalApproval || finalSaved === "approved") {
    finalStatus = "approved";
  }

  sections.push({
    key: "final_approval",
    label: "Final Approval",
    status: finalStatus,
    reviewedBy: cleanReviewer(contract.approvedBy),
  });

  const completed = sections.filter((s) => s.status === "approved").length;
  return {
    completed,
    total: sections.length,
    sections,
  };
}
