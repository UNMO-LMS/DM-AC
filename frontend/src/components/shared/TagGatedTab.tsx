import React from "react";
import { useTagPermission } from "../../hooks/useTagPermission";
import { WorkflowTagBadge } from "./WorkflowTagBadge";

export function TagGatedTab({
  entityType,
  sectionKey,
  children,
  className = "",
}: {
  entityType: string;
  sectionKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { hasPermission, enforcementMode, requiredTagNames } = useTagPermission(
    entityType,
    sectionKey
  );

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span>{children}</span>
      {requiredTagNames.length > 0 && (
        <WorkflowTagBadge
          tagNames={requiredTagNames}
          hasPermission={hasPermission}
          enforcementMode={enforcementMode}
          compact
        />
      )}
    </span>
  );
}
