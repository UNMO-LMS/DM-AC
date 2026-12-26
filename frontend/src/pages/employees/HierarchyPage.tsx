import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Network, RefreshCw } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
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

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Network className="w-6 h-6 text-[#A00000]" />
              Hierarchy
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Drag onto a manager to nest, or onto the top zone / “Move to top” to clear their line manager.
              Directors cannot be dragged — change Job Title / System Access on their profile to leave the
              Directors band.
            </p>
            <div className="mt-3 inline-flex flex-wrap rounded-2xl sm:rounded-full border border-gray-200 bg-white p-0.5 text-sm font-semibold max-w-full">
              <Link to="/employees" className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50">
                Directory
              </Link>
              <Link to="/team" className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50">
                Teams
              </Link>
              <Link to="/employees/attendance" className="px-4 py-1.5 rounded-full text-gray-600 hover:bg-gray-50">
                Attendance
              </Link>
              <span className="px-4 py-1.5 rounded-full bg-[#A00000] text-white">Hierarchy</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void reload()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error ? (
          <div className="rounded-2xl border border-red-100 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</div>
        ) : null}

        {loading && roots.length === 0 && directors.length === 0 ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#A00000]" />
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto p-6 min-h-[420px]">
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

            <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-3">Working hierarchy</p>

            <div
              className={`mb-5 max-w-md rounded-xl border-2 border-dashed px-4 py-3 text-center text-xs transition-colors ${
                rootDropActive
                  ? "border-[#A00000] bg-red-50 text-[#A00000] font-semibold"
                  : "border-gray-200 bg-gray-50 text-gray-500"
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
              <p className="text-sm text-gray-500 py-10">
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
        )}
      </div>
    </DashboardLayout>
  );
};
