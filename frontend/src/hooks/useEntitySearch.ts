import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { purchaseOrderService } from "../api/purchaseOrderService";
import { groupMentionResults } from "./useMentionSearch";
import type { MentionResult } from "../types/chat.types";

const SECTION_LABELS: Record<string, string> = {
  user: "People",
  purchase_order: "Purchase Orders",
};

type EntityKind = "user" | "purchase_order";

let userCache: MentionResult[] | null = null;
let poCache: MentionResult[] | null = null;

async function loadUsers(): Promise<MentionResult[]> {
  if (userCache) return userCache;
  try {
    const res = await api.get("/api/users/all");
    const users = res.data?.users ?? [];
    userCache = users.map((u: any) => ({
      type: "user" as const,
      id: String(u.id),
      userId: u.id,
      label: u.fullName || u.email,
      sublabel: u.email,
      avatarUrl: u.profileImage,
    }));
    return userCache ?? [];
  } catch {
    return [];
  }
}

async function loadPOs(): Promise<MentionResult[]> {
  if (poCache) return poCache;
  try {
    const pos = await purchaseOrderService.getAll();
    poCache = pos.slice(0, 200).map((po) => ({
      type: "purchase_order" as const,
      id: String(po.id),
      label: po.poNumber || `PO-${po.id}`,
      sublabel: (po as any).vendor?.vendorName,
    }));
    return poCache;
  } catch {
    return [];
  }
}

export function useEntitySearch(allowedTypes: EntityKind[] = ["user", "purchase_order"]) {
  const [results, setResults] = useState<MentionResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const search = useCallback(
    async (query: string) => {
      const q = query.toLowerCase().trim();
      if (!q) {
        setResults([]);
        return;
      }
      setLoading(true);
      const merged: MentionResult[] = [];

      if (allowedTypes.includes("user")) {
        const users = await loadUsers();
        users.forEach((u) => {
          const hay = `${u.label} ${u.sublabel || ""}`.toLowerCase();
          if (hay.includes(q)) merged.push(u);
        });
      }

      if (allowedTypes.includes("purchase_order")) {
        const searchTerm = q.startsWith("p") ? q.slice(1) : q;
        const pos = await loadPOs();
        pos.forEach((po) => {
          const hay = `${po.label} ${po.sublabel || ""}`.toLowerCase();
          if (hay.includes(searchTerm) || hay.includes(q)) merged.push(po);
        });
      }

      setResults(merged.slice(0, 20));
      setLoading(false);
    },
    [allowedTypes]
  );

  const debouncedSearch = useCallback(
    (query: string) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => search(query), 150);
    },
    [search]
  );

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    []
  );

  return {
    results,
    loading,
    debouncedSearch,
    sectionLabel: (t: string) => SECTION_LABELS[t] || t,
    groupMentionResults,
  };
}
