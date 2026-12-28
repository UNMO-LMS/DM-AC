import React, { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { PageSkeleton } from "../../components/ui/Skeleton";
import { OrgChartForest } from "../../components/hierarchy/OrgChartForest";
import { OrgChartCard, DND_TYPE } from "../../components/hierarchy/OrgChartCard";
import { useOrgTree } from "../../hooks/useOrgTree";
import type { OrgTreeNode } from "../../api/orgTreeService";

function collectNames(nodes: OrgTreeNode[], into: Map<number, string>) {
  for (const n of nodes) {
    into.set(n.id, n.fullName);
    collectNames(n.children, into);
  }
}

export const HierarchyPage: React.FC = () => {
  const {
    directors,
    roots,
    loading,
    error,
    draggingId,
    dropTargetId,
    setDraggingId,
    setDropTargetId,
    moveEmployee,
    reload,
  } = useOrgTree();
  const [rootDropActive, setRootDropActive] = useState(false);

  const nameById = useMemo(() => {
    const map = new Map<number, string>();
    collectNames(directors, map);
    collectNames(roots, map);
    return map;
  }, [directors, roots]);

  const promoteToTop = (id: number) => {
    void moveEmployee(id, null);
  };

  if (loading && roots.length === 0 && directors.length === 0) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
            Hierarchy
          </h1>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <NotificationBellButton />
          </div>
        </div>

        {error ? (
          <div className="rounded-[12px] border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="bg-white rounded-[12px] border border-gray-200/90 shadow-[0_1px_3px_rgba(16,24,40,0.04)] overflow-x-auto p-6 min-h-[420px]">
          {directors.length > 0 ? (
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-3">Directors</p>
              <div className="flex flex-wrap gap-3">
                {directors.map((d) => (
                  <OrgChartCard
                    key={d.id}
                    employee={d}
                    compact
                    acceptDrops={false}
                    isDragging={false}
                    isDropTarget={false}
                    onDragStartEmployee={() => {}}
                    onDragEndEmployee={() => {}}
                    onDragOverEmployee={() => {}}
                    onDropOnEmployee={() => {}}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <div className="mb-3">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Working hierarchy</p>
            <p className="text-[12.5px] text-gray-500 mt-0.5">
              Drag onto a manager to nest, or onto the top zone / “Move to top” to clear their line manager. Directors cannot be dragged.
            </p>
          </div>

          <div
            className={`mb-5 max-w-md rounded-lg border-2 border-dashed px-4 py-3 text-center text-xs transition-colors ${
              rootDropActive
                ? "border-[#9E0000] bg-red-50 text-[#9E0000] font-semibold"
                : "border-gray-200 bg-gray-50/80 text-gray-500"
            }`}
            onDragOver={(e) => {
              if (draggingId == null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setRootDropActive(true);
              setDropTargetId(null);
            }}
            onDragLeave={() => setRootDropActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setRootDropActive(false);
              const raw = e.dataTransfer.getData(DND_TYPE);
              const id = Number(raw || draggingId);
              if (Number.isFinite(id) && id > 0) void moveEmployee(id, null);
              setDraggingId(null);
              setDropTargetId(null);
            }}
          >
            Drop here to move someone to the top of the working hierarchy
          </div>

          {roots.length === 0 ? (
            <p className="text-[13px] text-gray-500 py-10">
              No working hierarchy yet. Set managers on employee profiles, or drag people once roots exist.
            </p>
          ) : (
            <OrgChartForest
              roots={roots}
              draggingId={draggingId}
              dropTargetId={dropTargetId}
              nameById={nameById}
              onDragStartEmployee={(id) => setDraggingId(id)}
              onDragEndEmployee={() => {
                setDraggingId(null);
                setDropTargetId(null);
                setRootDropActive(false);
              }}
              onDragOverEmployee={(id) => {
                setRootDropActive(false);
                setDropTargetId(id);
              }}
              onDropOnEmployee={(targetId) => {
                if (draggingId != null) void moveEmployee(draggingId, targetId);
                setDraggingId(null);
                setDropTargetId(null);
              }}
              onPromoteToTop={promoteToTop}
            />
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};
