import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export type VisitedPage = {
  path: string;
  title: string;
  category: string;
  visits: number;
  lastVisited: number;
};

const STORAGE_KEY = "mrp_frequent_page_visits_v1";

const PAGE_METADATA: Record<string, { title: string; category: string }> = {
  "/quotations": { title: "Quotations", category: "sales" },
  "/estimation": { title: "Estimation Logic", category: "sales" },
  "/sales-orders": { title: "Sales Orders", category: "sales" },
  "/customers": { title: "Customers", category: "sales" },
  "/invoices": { title: "Invoices", category: "finance" },
  "/jobs": { title: "Job Tracker", category: "manufacturing" },
  "/purchase-orders": { title: "Purchase Orders", category: "purchasing" },
  "/vendors": { title: "Vendors", category: "purchasing" },
  "/inventory": { title: "Inventory", category: "stock" },
  "/items": { title: "Items Catalog", category: "stock" },
  "/calendar": { title: "Calendar & Schedule", category: "calendar" },
  "/employees/attendance": { title: "Attendance & Leaves", category: "hr" },
  "/quality-control": { title: "Quality Control", category: "quality" },
  "/rfqs": { title: "RFQs", category: "purchasing" },
  "/goods-received": { title: "Goods Received", category: "purchasing" },
  "/purchase-planning": { title: "Purchase Planning", category: "purchasing" },
  "/contracts": { title: "Contract Reviews", category: "sales" },
  "/scheduling": { title: "Machine Scheduling", category: "manufacturing" },
  "/integrations": { title: "Integrations & Xero", category: "settings" },
  "/employees": { title: "Employees", category: "hr" },
  "/team": { title: "Teams", category: "hr" },
  "/chat": { title: "Machine Chat", category: "communication" },
};

// Default seed if no visits recorded yet
const DEFAULT_FAVORITES: VisitedPage[] = [
  { path: "/quotations", title: "Quotations", category: "sales", visits: 12, lastVisited: Date.now() },
  { path: "/sales-orders", title: "Sales Orders", category: "sales", visits: 10, lastVisited: Date.now() - 1000 },
  { path: "/jobs", title: "Job Tracker", category: "manufacturing", visits: 8, lastVisited: Date.now() - 2000 },
  { path: "/employees/attendance", title: "Attendance & Leaves", category: "hr", visits: 6, lastVisited: Date.now() - 3000 },
];

export function getStoredPageVisits(): Record<string, VisitedPage> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function recordPageVisit(pathname: string) {
  // Normalize path (e.g. /quotations/add -> /quotations)
  let cleanPath = pathname.split("?")[0].split("#")[0];
  if (cleanPath.endsWith("/") && cleanPath.length > 1) {
    cleanPath = cleanPath.slice(0, -1);
  }

  // Find matching metadata key
  let matchedKey = Object.keys(PAGE_METADATA).find((k) => cleanPath === k || cleanPath.startsWith(`${k}/`));

  if (!matchedKey) return;

  const visits = getStoredPageVisits();
  const existing = visits[matchedKey] || {
    path: matchedKey,
    title: PAGE_METADATA[matchedKey].title,
    category: PAGE_METADATA[matchedKey].category,
    visits: 0,
    lastVisited: Date.now(),
  };

  visits[matchedKey] = {
    ...existing,
    visits: existing.visits + 1,
    lastVisited: Date.now(),
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
  } catch (err) {
    console.warn("Failed to store page visit count:", err);
  }
}

export function getTopVisitedPages(limit: number = 4): VisitedPage[] {
  const visitsMap = getStoredPageVisits();
  const entries = Object.values(visitsMap);

  if (entries.length === 0) {
    return DEFAULT_FAVORITES.slice(0, limit);
  }

  // Sort by visits DESC, then lastVisited DESC
  entries.sort((a, b) => b.visits - a.visits || b.lastVisited - a.lastVisited);

  // Fill up with default favorites if user has fewer than `limit` visits logged
  const usedPaths = new Set(entries.map((e) => e.path));
  for (const def of DEFAULT_FAVORITES) {
    if (entries.length >= limit) break;
    if (!usedPaths.has(def.path)) {
      entries.push(def);
      usedPaths.add(def.path);
    }
  }

  return entries.slice(0, limit);
}

/** Hook to automatically record page visits as the user navigates */
export function usePageVisitTracker() {
  const location = useLocation();

  useEffect(() => {
    recordPageVisit(location.pathname);
  }, [location.pathname]);
}
