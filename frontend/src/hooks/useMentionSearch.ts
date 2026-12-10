import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { purchaseOrderService } from "../api/purchaseOrderService";
import type { ChatParticipant, MentionResult } from "../types/chat.types";

type EntityCache = {
  purchase_order: MentionResult[] | null;
  sales_order: MentionResult[] | null;
  quotation: MentionResult[] | null;
  job: MentionResult[] | null;
};

const EMPTY_CACHE: EntityCache = {
  purchase_order: null,
  sales_order: null,
  quotation: null,
  job: null,
};

async function loadEntityCache(type: keyof EntityCache): Promise<MentionResult[]> {
  try {
    if (type === "purchase_order") {
      const pos = await purchaseOrderService.getAll();
      return pos.slice(0, 200).map((po) => ({
        type: "purchase_order",
        id: String(po.id),
        label: po.poNumber || `PO-${po.id}`,
        sublabel: (po as any).vendor?.vendorName || (po as any).vendorName || undefined,
      }));
    }
    if (type === "sales_order") {
      const res = await api.get("/api/sales-orders/all");
      const list = res.data?.data ?? res.data?.salesOrders ?? [];
      return list.slice(0, 200).map((so: any) => ({
        type: "sales_order",
        id: String(so.id),
        label: so.sales_order_number || so.salesOrderNumber || `SO-${so.id}`,
        sublabel: so.customer_name || so.customerName,
      }));
    }
    if (type === "quotation") {
      const res = await api.get("/api/quotations/all");
      const list = res.data?.quotations ?? res.data?.data ?? [];
      return list.slice(0, 200).map((q: any) => ({
        type: "quotation",
        id: String(q.id),
        label: q.quotation_number || `QT-${q.id}`,
        sublabel: q.customer_name || q.customer?.customerName,
      }));
    }
    if (type === "job") {
      const res = await api.get("/api/jobs/all");
      const list = res.data?.jobs ?? res.data?.data ?? [];
      return list.slice(0, 200).map((j: any) => ({
        type: "job",
        id: String(j.id),
        label: j.job_number || j.jobNumber || `JOB-${j.id}`,
        sublabel: j.item_title || j.itemTitle,
      }));
    }
  } catch {
    return [];
  }
  return [];
}

const SECTION_LABELS: Record<string, string> = {
  user: "People",
  purchase_order: "Purchase Orders",
  sales_order: "Sales Orders",
  quotation: "Quotations",
  job: "Jobs",
  item: "Items",
  vendor: "Vendors",
};

export function useMentionSearch(participants: ChatParticipant[], currentUserId?: number | null) {
  const cacheRef = useRef<EntityCache>({ ...EMPTY_CACHE });
  const [results, setResults] = useState<MentionResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const search = useCallback(
    async (query: string, trigger: "@" | "#") => {
      const q = query.toLowerCase().trim();
      setLoading(true);
      const merged: MentionResult[] = [];

      if (trigger === "@") {
        participants.forEach((p) => {
          if (currentUserId && p.userId === currentUserId) return;
          if (!q || p.fullName.toLowerCase().includes(q)) {
            merged.push({
              type: "user",
              id: String(p.userId),
              userId: p.userId,
              label: p.fullName,
              avatarUrl: p.profileImage ?? undefined,
            });
          }
        });
      } else if (trigger === "#") {
        const entityHints: { prefix: string; type: keyof EntityCache }[] = [
          { prefix: "p", type: "purchase_order" },
          { prefix: "s", type: "sales_order" },
          { prefix: "q", type: "quotation" },
          { prefix: "j", type: "job" },
        ];

        let targetHints = entityHints;
        let searchTerm = q;

        if (q.length > 0) {
          const firstChar = q[0];
          const matchHint = entityHints.find((h) => h.prefix === firstChar);
          if (matchHint) {
            targetHints = [matchHint];
            searchTerm = q.slice(1);
          }
        }

        for (const hint of targetHints) {
          if (!cacheRef.current[hint.type]) {
            cacheRef.current[hint.type] = await loadEntityCache(hint.type);
          }
          const items = cacheRef.current[hint.type] ?? [];
          items.forEach((item) => {
            if (!searchTerm) {
              merged.push(item);
            } else {
              const hay = `${item.label} ${item.sublabel || ""}`.toLowerCase();
              if (hay.includes(searchTerm) || item.label.toLowerCase().includes(searchTerm)) {
                merged.push(item);
              }
            }
          });
        }
      }

      setResults(merged.slice(0, 20));
      setLoading(false);
    },
    [participants]
  );

  const debouncedSearch = useCallback(
    (query: string, trigger: "@" | "#") => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => search(query, trigger), 150);
    },
    [search]
  );

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  return { results, loading, debouncedSearch, sectionLabel: (t: string) => SECTION_LABELS[t] || t };
}

export function groupMentionResults(results: MentionResult[]): { type: string; items: MentionResult[] }[] {
  const map = new Map<string, MentionResult[]>();
  results.forEach((r) => {
    if (!map.has(r.type)) map.set(r.type, []);
    map.get(r.type)!.push(r);
  });
  return [...map.entries()].map(([type, items]) => ({ type, items }));
}
