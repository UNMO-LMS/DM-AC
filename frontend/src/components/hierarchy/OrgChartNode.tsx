import React from "react";
import type { OrgTreeNode } from "../../api/orgTreeService";
import { OrgChartCard } from "./OrgChartCard";

type Props = {
  node: OrgTreeNode;
  draggingId: number | null;
  dropTargetId: number | null;
  nameById: Map<number, string>;
  onDragStartEmployee: (id: number) => void;
  onDragEndEmployee: () => void;
  onDragOverEmployee: (id: number) => void;
  onDropOnEmployee: (targetId: number) => void;
  onPromoteToTop: (id: number) => void;
};

export const OrgChartNode: React.FC<Props> = ({
  node,
  draggingId,
  dropTargetId,
  nameById,
  onDragStartEmployee,
  onDragEndEmployee,
  onDragOverEmployee,
  onDropOnEmployee,
  onPromoteToTop,
}) => {
  const reportsToName =
    node.reportsToUserId != null ? nameById.get(node.reportsToUserId) || null : null;

  return (
    <div className="flex flex-col items-center">
      <OrgChartCard
        employee={node}
        acceptDrops={!node.isDirectorTier}
        isDragging={draggingId === node.id}
        isDropTarget={dropTargetId === node.id && draggingId !== node.id}
        reportsToName={reportsToName}
        onDragStartEmployee={onDragStartEmployee}
        onDragEndEmployee={onDragEndEmployee}
        onDragOverEmployee={onDragOverEmployee}
        onDropOnEmployee={onDropOnEmployee}
        onPromoteToTop={onPromoteToTop}
      />
      {node.children.length > 0 ? (
        <div className="flex flex-col items-center mt-2">
          <div className="w-px h-4 bg-gray-300" />
          <div className="flex gap-6 relative pt-2">
            {node.children.length > 1 ? (
              <div className="absolute top-0 left-6 right-6 h-px bg-gray-300" />
            ) : null}
            {node.children.map((child) => (
              <div key={child.id} className="flex flex-col items-center">
                <div className="w-px h-3 bg-gray-300" />
                <OrgChartNode
                  node={child}
                  draggingId={draggingId}
                  dropTargetId={dropTargetId}
                  nameById={nameById}
                  onDragStartEmployee={onDragStartEmployee}
                  onDragEndEmployee={onDragEndEmployee}
                  onDragOverEmployee={onDragOverEmployee}
                  onDropOnEmployee={onDropOnEmployee}
                  onPromoteToTop={onPromoteToTop}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
