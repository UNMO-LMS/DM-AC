import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { orgTreeService, type OrgTreeNode } from "../api/orgTreeService";

function collectDescendants(node: OrgTreeNode, into: Set<number>) {
  for (const c of node.children) {
    into.add(c.id);
    collectDescendants(c, into);
  }
}

function findNode(nodes: OrgTreeNode[], id: number): OrgTreeNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNode(n.children, id);
    if (found) return found;
  }
  return null;
}

function cloneForest(nodes: OrgTreeNode[]): OrgTreeNode[] {
  return nodes.map((n) => ({ ...n, children: cloneForest(n.children) }));
}

function removeNode(nodes: OrgTreeNode[], id: number): { forest: OrgTreeNode[]; removed: OrgTreeNode | null } {
  let removed: OrgTreeNode | null = null;
  const walk = (list: OrgTreeNode[]): OrgTreeNode[] => {
    const next: OrgTreeNode[] = [];
    for (const n of list) {
      if (n.id === id) {
        removed = { ...n, children: cloneForest(n.children) };
        continue;
      }
      next.push({ ...n, children: walk(n.children) });
    }
    return next;
  };
  return { forest: walk(nodes), removed };
}

function insertUnder(nodes: OrgTreeNode[], parentId: number, child: OrgTreeNode): OrgTreeNode[] {
  return nodes.map((n) => {
    if (n.id === parentId) {
      return {
        ...n,
        children: [...n.children, { ...child, reportsToUserId: parentId, children: child.children }],
      };
    }
    return { ...n, children: insertUnder(n.children, parentId, child) };
  });
}

export function useOrgTree() {
  const [directors, setDirectors] = useState<OrgTreeNode[]>([]);
  const [roots, setRoots] = useState<OrgTreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dropTargetId, setDropTargetId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await orgTreeService.getTree();
      setDirectors(data.directors);
      setRoots(data.roots);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load hierarchy");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const allWorking = useMemo(() => roots, [roots]);

  const moveEmployee = useCallback(
    async (draggedId: number, newManagerId: number | null) => {
      const dragged = findNode(allWorking, draggedId);
      if (!dragged) {
        toast.error("Only people in the working hierarchy can be moved here");
        return;
      }

      // Promote to top of working hierarchy (clear manager)
      if (newManagerId == null) {
        if (!dragged.reportsToUserId) {
          toast.error("Already at the top of the working hierarchy");
          return;
        }
        const prevRoots = cloneForest(roots);
        const { forest, removed } = removeNode(roots, draggedId);
        if (!removed) return;
        setRoots([{ ...removed, reportsToUserId: null }, ...forest]);

        try {
          await orgTreeService.moveEmployee(draggedId, null);
          toast.success(`${removed.fullName} is now at the top of the hierarchy`);
          await reload();
        } catch (err: any) {
          setRoots(prevRoots);
          toast.error(err?.response?.data?.message || "Move failed");
        }
        return;
      }

      if (draggedId === newManagerId) {
        toast.error("Cannot report to yourself");
        return;
      }

      const target = findNode(allWorking, newManagerId) || findNode(directors, newManagerId);
      if (!target) {
        toast.error("Drop target not found");
        return;
      }
      if (target.isDirectorTier) {
        toast.error("Directors are not valid managers in the working hierarchy");
        return;
      }

      const descendants = new Set<number>();
      collectDescendants(dragged, descendants);
      if (descendants.has(newManagerId)) {
        toast.error("Cannot move a manager under their own report");
        return;
      }

      const prevRoots = cloneForest(roots);
      const { forest, removed } = removeNode(roots, draggedId);
      if (!removed) return;
      const optimistic = insertUnder(forest, newManagerId, removed);
      setRoots(optimistic);

      try {
        await orgTreeService.moveEmployee(draggedId, newManagerId);
        toast.success(`${removed.fullName} now reports to ${target.fullName}`);
        await reload();
      } catch (err: any) {
        setRoots(prevRoots);
        toast.error(err?.response?.data?.message || "Move failed");
      }
    },
    [allWorking, directors, reload, roots]
  );

  return {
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
  };
}
