import React, { useMemo } from "react";
import type { OrgTreeNode } from "../../api/orgTreeService";
import { OrgChartCard } from "./OrgChartCard";

const CARD_W = 168;
const CARD_H = 128;
const GAP_X = 16;
const GAP_Y = 40;
const COL_W = CARD_W + GAP_X;

type LaidOut = {
  node: OrgTreeNode;
  x: number;
  y: number;
};

function layoutTree(root: OrgTreeNode, depth: number, nextLeafX: { value: number }, out: LaidOut[]): number {
  if (!root.children.length) {
    const x = nextLeafX.value;
    nextLeafX.value += COL_W;
    out.push({ node: root, x, y: depth * (CARD_H + GAP_Y) });
    return x;
  }

  const childXs = root.children.map((c) => layoutTree(c, depth + 1, nextLeafX, out));
  const x = (Math.min(...childXs) + Math.max(...childXs)) / 2;
  out.push({ node: root, x, y: depth * (CARD_H + GAP_Y) });
  return x;
}

function layoutForest(roots: OrgTreeNode[]): { nodes: LaidOut[]; width: number; height: number; byId: Map<number, LaidOut> } {
  const nodes: LaidOut[] = [];
  const nextLeafX = { value: 0 };
  for (const root of roots) {
    layoutTree(root, 0, nextLeafX, nodes);
    nextLeafX.value += GAP_X; // small gap between top-level trees
  }
  const byId = new Map(nodes.map((n) => [n.node.id, n]));
  const maxX = nodes.reduce((m, n) => Math.max(m, n.x + CARD_W), CARD_W);
  const maxY = nodes.reduce((m, n) => Math.max(m, n.y + CARD_H), CARD_H);
  return { nodes, width: maxX, height: maxY, byId };
}

type Props = {
  roots: OrgTreeNode[];
  draggingId: number | null;
  dropTargetId: number | null;
  nameById: Map<number, string>;
  onDragStartEmployee: (id: number) => void;
  onDragEndEmployee: () => void;
  onDragOverEmployee: (id: number) => void;
  onDropOnEmployee: (targetId: number) => void;
  onPromoteToTop: (id: number) => void;
};

export const OrgChartForest: React.FC<Props> = ({
  roots,
  draggingId,
  dropTargetId,
  nameById,
  onDragStartEmployee,
  onDragEndEmployee,
  onDragOverEmployee,
  onDropOnEmployee,
  onPromoteToTop,
}) => {
  const { nodes, width, height, byId } = useMemo(() => layoutForest(roots), [roots]);

  const edges = useMemo(() => {
    const lines: { key: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const item of nodes) {
      for (const child of item.node.children) {
        const c = byId.get(child.id);
        if (!c) continue;
        const x1 = item.x + CARD_W / 2;
        const y1 = item.y + CARD_H;
        const x2 = c.x + CARD_W / 2;
        const y2 = c.y;
        const midY = y1 + (y2 - y1) / 2;
        lines.push(
          { key: `${item.node.id}-${child.id}-v1`, x1, y1, x2: x1, y2: midY },
          { key: `${item.node.id}-${child.id}-h`, x1, y1: midY, x2, y2: midY },
          { key: `${item.node.id}-${child.id}-v2`, x1: x2, y1: midY, x2, y2 }
        );
      }
    }
    return lines;
  }, [nodes, byId]);

  return (
    <div className="relative mx-auto" style={{ width, height: height + 8, minWidth: "100%" }}>
      <svg
        className="absolute inset-0 pointer-events-none text-gray-300"
        width={width}
        height={height + 8}
        aria-hidden
      >
        {edges.map((e) => (
          <line
            key={e.key}
            x1={e.x1}
            y1={e.y1}
            x2={e.x2}
            y2={e.y2}
            stroke="currentColor"
            strokeWidth={1}
          />
        ))}
      </svg>
      {nodes.map(({ node, x, y }) => {
        const reportsToName =
          node.reportsToUserId != null ? nameById.get(node.reportsToUserId) || null : null;
        return (
          <div key={node.id} className="absolute" style={{ left: x, top: y, width: CARD_W }}>
            <OrgChartCard
              employee={node}
              compact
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
          </div>
        );
      })}
    </div>
  );
};
