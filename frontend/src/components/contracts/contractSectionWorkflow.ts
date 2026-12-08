import type { LucideIcon } from "lucide-react";
import { AlertCircle, CheckCircle2, Clock, PauseCircle } from "lucide-react";

export type ContractSectionWorkflowStatus = "pending" | "approved" | "rejected" | "on_hold";

export const CONTRACT_SECTION_KEYS = [
  "commercial",
  "production",
  "quality",
  "supply_chain",
  "attachments",
  "final_approval",
] as const;

/** Review sections that can reject the contract and stop linked sales order activity. */
export const CONTRACT_CORE_REVIEW_SECTION_KEYS = [
  "commercial",
  "production",
  "quality",
  "supply_chain",
] as const;

export type ContractCoreReviewSectionKey = (typeof CONTRACT_CORE_REVIEW_SECTION_KEYS)[number];

export type ContractSectionKey = (typeof CONTRACT_SECTION_KEYS)[number];

export function sectionWorkflowStyle(status: ContractSectionWorkflowStatus): {
  card: string;
  badge: string;
  label: string;
  icon: LucideIcon;
} {
  switch (status) {
    case "approved":
      return {
        card: "bg-emerald-50/70 border-emerald-200/90",
        badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
        label: "Complete",
        icon: CheckCircle2,
      };
    case "rejected":
      return {
        card: "bg-red-50/70 border-red-200/90",
        badge: "bg-red-100 text-red-800 border-red-200",
        label: "Rejected",
        icon: AlertCircle,
      };
    case "on_hold":
      return {
        card: "bg-amber-50/70 border-amber-200/90",
        badge: "bg-amber-100 text-amber-900 border-amber-200",
        label: "On hold",
        icon: PauseCircle,
      };
    default:
      return {
        card: "bg-white border-gray-300",
        badge: "bg-gray-100 text-gray-600 border-gray-200",
        label: "Pending",
        icon: Clock,
      };
  }
}

export function hasAnyCoreSectionRejected(
  states?: Record<string, ContractSectionWorkflowStatus | string | null | undefined> | null,
  reviews?: {
    commercial?: { isCompleted?: string | null };
    production?: { isCompleted?: string | null };
    quality?: { isCompleted?: string | null };
    supplyChain?: { isCompleted?: string | null };
  }
): boolean {
  if (states && CONTRACT_CORE_REVIEW_SECTION_KEYS.some((key) => states[key] === "rejected")) {
    return true;
  }
  if (!states && reviews) {
    return [reviews.commercial, reviews.production, reviews.quality, reviews.supplyChain].some(
      (r) => r?.isCompleted === "No"
    );
  }
  return false;
}

/** Section badge: Yes + checklist done = complete; No = rejected; otherwise pending. */
export function deriveCoreSectionDisplayStatus(
  review?: { isCompleted?: string | null },
  checklistComplete = true
): ContractSectionWorkflowStatus {
  if (review?.isCompleted === "No") return "rejected";
  if (review?.isCompleted === "Yes") {
    return checklistComplete ? "approved" : "pending";
  }
  return "pending";
}

/** Section tint/chip from review-complete flag (and optional explicit legacy state). */
export function deriveSectionWorkflowStatus(
  review?: { isCompleted?: string | null },
  sectionDone?: boolean,
  explicit?: ContractSectionWorkflowStatus | string | null,
  checklistComplete = true
): ContractSectionWorkflowStatus {
  if (review?.isCompleted === "No" || explicit === "rejected") return "rejected";
  if (explicit === "on_hold") return "on_hold";
  if (review?.isCompleted === "Yes") {
    return checklistComplete ? "approved" : "pending";
  }
  if (explicit === "approved") return checklistComplete ? "approved" : "pending";
  if (sectionDone) return "approved";
  return "pending";
}

/** Overall contract status from section decisions and review-complete flags. */
export function deriveContractStatusFromReviews(
  reviews: {
    commercial?: { isCompleted?: string | null };
    production?: { isCompleted?: string | null };
    quality?: { isCompleted?: string | null };
    supplyChain?: { isCompleted?: string | null };
  },
  final?: { approvedBy?: string | null; finalApprovalDate?: string | null },
  sectionStates?: Record<string, ContractSectionWorkflowStatus | string | null | undefined> | null,
  allRequiredQuestionsAnswered = true
): string {
  if (hasAnyCoreSectionRejected(sectionStates, reviews)) return "Rejected";

  const core = [
    reviews.commercial,
    reviews.production,
    reviews.quality,
    reviews.supplyChain,
  ];

  if (!core.every((r) => r?.isCompleted === "Yes")) return "Pending";
  if (!allRequiredQuestionsAnswered) return "Pending";
  if (final?.approvedBy?.trim() && final.finalApprovalDate) return "Approved";
  return "Pending";
}

export function workflowStatesFromReviews(
  reviews: {
    commercial?: { isCompleted?: string | null };
    production?: { isCompleted?: string | null };
    quality?: { isCompleted?: string | null };
    supplyChain?: { isCompleted?: string | null };
  },
  extras?: {
    attachmentsDone?: boolean;
    finalDone?: boolean;
    overrides?: Record<string, ContractSectionWorkflowStatus | string | null | undefined> | null;
  }
): Record<string, ContractSectionWorkflowStatus> {
  const fromReview = (key: ContractCoreReviewSectionKey, review?: { isCompleted?: string | null }) => {
    const override = extras?.overrides?.[key];
    if (override === "rejected" || review?.isCompleted === "No") return "rejected";
    if (override === "on_hold") return "on_hold";
    if (review?.isCompleted === "Yes") return "approved";
    if (override === "approved") return "approved";
    return "pending";
  };

  const flag = (yes?: boolean) => (yes ? "approved" : "pending");

  return {
    commercial: fromReview("commercial", reviews.commercial),
    production: fromReview("production", reviews.production),
    quality: fromReview("quality", reviews.quality),
    supply_chain: fromReview("supply_chain", reviews.supplyChain),
    attachments: flag(extras?.attachmentsDone),
    final_approval: flag(extras?.finalDone),
  };
}

export const SECTION_REJECTION_CONFIRM = {
  title: "Reject this section?",
  message:
    "Are you sure? Setting this section to No will stop the sales order for this line and save this contract review as a historical record after you save.",
} as const;
