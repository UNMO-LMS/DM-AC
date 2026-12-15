import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ExternalLink } from "lucide-react";
import { AppAnchoredPanel } from "../ui/anchored-select";
import { getContractStatusAppearance } from "./ContractStatusPill";
import { sectionWorkflowStyle } from "./contractSectionWorkflow";
import type {
  Contract,
  ContractSectionProgress,
  ContractSectionProgressItem,
  ContractSectionWorkflowStatus,
} from "../../types/contract.types";

const FALLBACK_SECTIONS: ReadonlyArray<{
  key: ContractSectionProgressItem["key"];
  label: string;
}> = [
  { key: "commercial", label: "Commercial Review" },
  { key: "production", label: "Production Review" },
  { key: "quality", label: "Quality Review" },
  { key: "supply_chain", label: "Supply Chain Review" },
  { key: "final_approval", label: "Final Approval" },
];

function parseStates(raw: unknown): Record<string, ContractSectionWorkflowStatus | string> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, ContractSectionWorkflowStatus | string>)
    : {};
}

function normalizeStatus(value?: string | null): ContractSectionWorkflowStatus {
  if (value === "approved" || value === "rejected" || value === "on_hold") return value;
  return "pending";
}

/**
 * Resolves per-section completion for a contract row, preferring server-computed
 * `contract.sectionProgress` and falling back to client-side derivation if absent.
 */
export function resolveContractSectionProgress(contract: Contract): ContractSectionProgress {
  if (contract.sectionProgress && Array.isArray(contract.sectionProgress.sections) && contract.sectionProgress.sections.length > 0) {
    return contract.sectionProgress;
  }

  const savedStates = parseStates(
    contract.sectionWorkflowStates ?? contract.section_workflow_states
  );
  const isRejectedOverall =
    String(contract.status || "").trim().toLowerCase() === "rejected" ||
    String(contract.cancellation || "").trim().toLowerCase() === "yes";
  const hasExplicitCoreRejection = (["commercial", "production", "quality", "supply_chain"] as const).some(
    (k) => savedStates[k] === "rejected"
  );

  const sections: ContractSectionProgressItem[] = FALLBACK_SECTIONS.map(({ key, label }) => {
    const explicit = savedStates[key];
    let status: ContractSectionWorkflowStatus = normalizeStatus(explicit);
    let reviewedBy: string | null = null;

    if (key === "production" && contract.productionReview) {
      reviewedBy = contract.productionReview.reviewedBy?.trim() || null;
      if (explicit !== "rejected" && explicit !== "on_hold") {
        if (contract.productionReview.isCompleted === "Yes") {
          status = "approved";
        } else if (isRejectedOverall && !hasExplicitCoreRejection && contract.productionReview.isCompleted === "No") {
          status = "rejected";
        }
      }
    } else if (key === "final_approval") {
      reviewedBy = contract.approvedBy?.trim() || null;
      if (
        explicit !== "rejected" &&
        explicit !== "on_hold" &&
        Boolean(reviewedBy && contract.finalApprovalDate)
      ) {
        status = "approved";
      }
    }

    return { key, label, status, reviewedBy };
  });

  const completed = sections.filter((s) => s.status === "approved").length;
  return { completed, total: sections.length, sections };
}

function iconColorClass(status: ContractSectionWorkflowStatus): string {
  switch (status) {
    case "approved":
      return "text-emerald-600";
    case "rejected":
      return "text-red-600";
    case "on_hold":
      return "text-amber-600";
    default:
      return "text-gray-400";
  }
}

export const ContractStatusProgressDropdown: React.FC<{ contract: Contract }> = ({ contract }) => {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  const appearance = getContractStatusAppearance(contract.status);
  const progress = useMemo(() => resolveContractSectionProgress(contract), [contract]);
  const pct = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;
  const hasRejected = progress.sections.some((s) => s.status === "rejected");
  const barColorClass = hasRejected
    ? "bg-red-500"
    : progress.completed >= progress.total
      ? "bg-emerald-500"
      : "bg-amber-500";

  return (
    <div className="inline-flex items-center">
      <button
        ref={anchorRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`${progress.completed} of ${progress.total} sections completed`}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all hover:brightness-95 whitespace-nowrap"
        style={{ background: appearance.bg, color: appearance.text }}
      >
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: appearance.dot }} />
        <span>{appearance.label}</span>
        <span className="opacity-45 font-normal">·</span>
        <span className="tabular-nums font-bold">
          {progress.completed}/{progress.total}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AppAnchoredPanel
        anchorRef={anchorRef}
        isOpen={open}
        onClose={() => setOpen(false)}
        align="right"
        minPanelWidth={280}
        maxPanelWidth={320}
        maxHeight={380}
        panelRole="menu"
        className="!p-0 overflow-hidden"
      >
        <div
          className="w-full bg-white text-left"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3.5 py-2.5 border-b border-gray-100 bg-gray-50/70">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-gray-800">Review Progress</span>
              <span className="font-semibold text-gray-600 tabular-nums">
                {progress.completed}/{progress.total} completed
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${barColorClass}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-gray-100">
            {progress.sections.map((sec) => {
              const wf = sectionWorkflowStyle(sec.status);
              const StatusIcon = wf.icon;
              const showReviewer =
                Boolean(sec.reviewedBy) && (sec.status === "approved" || sec.status === "rejected");
              return (
                <div
                  key={sec.key}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StatusIcon className={`w-4 h-4 shrink-0 ${iconColorClass(sec.status)}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-gray-800 truncate">
                        {sec.label}
                      </div>
                      {showReviewer && (
                        <div className="text-[11px] text-gray-400 truncate">
                          {sec.reviewedBy}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${wf.badge}`}
                  >
                    {wf.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="p-2 border-t border-gray-100 bg-gray-50/60">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                navigate(`/contracts/edit/${contract.id}`);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#A00000] hover:bg-red-50 transition-colors cursor-pointer"
            >
              <span>Open Contract Review</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </AppAnchoredPanel>
    </div>
  );
};
