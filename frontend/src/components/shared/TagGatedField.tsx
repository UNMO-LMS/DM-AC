import React from "react";
import toast from "react-hot-toast";
import { useTagPermission } from "../../hooks/useTagPermission";
import { WorkflowTagBadge } from "./WorkflowTagBadge";

const warnedFieldKeys = new Set<string>();

export function TagGatedField({
  entityType,
  sectionKey,
  fieldKey,
  entityId,
  children,
  className = "",
  showInheritedBadge = false,
}: {
  entityType: string;
  sectionKey: string;
  fieldKey: string;
  entityId?: number | null;
  children: React.ReactNode;
  className?: string;
  showInheritedBadge?: boolean;
}) {
  const {
    hasPermission,
    enforcementMode,
    isFieldOverride,
    requiredTagNames,
    loading,
  } = useTagPermission(entityType, sectionKey, fieldKey);

  const hasTags = requiredTagNames.length > 0;
  const shouldDisplayBadge = hasTags && (isFieldOverride || showInheritedBadge);
  const isStrictLocked = !loading && hasTags && !hasPermission && enforcementMode === "strict";
  const isSoftWarn = !loading && hasTags && !hasPermission && enforcementMode !== "strict";

  const warnKey = `${entityType}:${sectionKey}:${fieldKey}:${entityId ?? "new"}`;
  const tagLabel = requiredTagNames.join(", ");

  const triggerSoftWarn = () => {
    if (!isSoftWarn || warnedFieldKeys.has(warnKey)) return;
    warnedFieldKeys.add(warnKey);
    toast(
      `Field "${fieldKey}" is owned by "${tagLabel}". Your edit will be logged and tag owners notified.`,
      { duration: 6000, id: warnKey, icon: "⚠️" }
    );
  };

  return (
    <div className={`relative ${className}`}>
      {shouldDisplayBadge && (
        <div className="flex justify-end mb-1">
          <WorkflowTagBadge
            tagNames={requiredTagNames}
            hasPermission={hasPermission}
            enforcementMode={enforcementMode}
            compact
          />
        </div>
      )}
      <div
        className={
          isStrictLocked
            ? "cursor-not-allowed opacity-60 [&>*]:pointer-events-none select-none"
            : isSoftWarn
              ? "ring-1 ring-amber-200/80 rounded-lg"
              : ""
        }
        title={isStrictLocked ? `Restricted to ${tagLabel} tag` : undefined}
        onFocusCapture={triggerSoftWarn}
        onPointerDownCapture={triggerSoftWarn}
      >
        {children}
      </div>
    </div>
  );
}
