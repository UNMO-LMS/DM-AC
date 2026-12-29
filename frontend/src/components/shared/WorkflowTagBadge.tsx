import { Lock, Tags } from "lucide-react";
import type { WorkflowEnforcementMode } from "../../api/workflowService";

export function WorkflowTagBadge({
  tagNames,
  hasPermission,
  enforcementMode = "warn",
  compact = false,
  className = "",
}: {
  tagNames: string[];
  hasPermission: boolean;
  enforcementMode?: WorkflowEnforcementMode;
  compact?: boolean;
  className?: string;
}) {
  if (!tagNames.length) return null;

  const isStrict = enforcementMode === "strict";
  const label = tagNames.join(", ");

  const pillClass = !hasPermission
    ? isStrict
      ? "bg-[#A00000]/10 text-[#A00000] border-[#A00000]/25"
      : "bg-amber-50 text-amber-800 border-amber-200"
    : "bg-gray-100 text-gray-700 border-gray-200";

  return (
    <span className={`relative inline-flex items-center group/tagbadge ${className}`}>
      <span
        className={`inline-flex items-center gap-1 rounded-full border font-medium ${pillClass} ${
          compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
        }`}
      >
        {isStrict && !hasPermission ? (
          <Lock className={compact ? "w-2.5 h-2.5 shrink-0" : "w-3 h-3 shrink-0"} />
        ) : (
          <Tags className={compact ? "w-2.5 h-2.5 shrink-0 text-[#A00000]" : "w-3 h-3 shrink-0 text-[#A00000]"} />
        )}
        <span className="truncate max-w-[140px]">{label}</span>
      </span>

      <span className="pointer-events-none opacity-0 group-hover/tagbadge:opacity-100 transition-opacity absolute right-0 top-full mt-1.5 z-40 w-52 rounded-lg bg-[#0B0B0B] text-white p-2.5 shadow-lg text-left text-[11px]">
        <span className="block font-semibold text-white">Owned by: {label}</span>
        <span className="block text-gray-300 mt-0.5">
          {hasPermission
            ? "You have access to edit."
            : isStrict
              ? "Locked — only tag members can edit."
              : "Editing will notify tag owners."}
        </span>
      </span>
    </span>
  );
}
