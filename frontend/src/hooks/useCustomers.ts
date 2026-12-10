import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { customerService } from "../api/customerService";
import type {
  Customer,
  CustomerDashboardStats,
  DashboardUser,
} from "../types/customer.types";

interface UseCustomersResult {
  loading: boolean;
  error: string | null;
  stats: CustomerDashboardStats | null;
  customers: Customer[];
  user: DashboardUser | null;
  refetch: () => void;
}

/**
 * Loads everything the Customers dashboard needs: KPI/chart stats, the customer
 * list and the current user. Centralising this here keeps pages thin and lets
 * other customer pages (list, detail) reuse the same fetching logic.
 */
export function useCustomers(): UseCustomersResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<CustomerDashboardStats | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      try {
        setError(null);

        const [statsRes, userRes, custRes] = await Promise.all([
          customerService.getDashboardStats(),
          api.get("/api/dashboard-data"),
          customerService.getAllCustomers(),
        ]);

        if (cancelled) return;

        if (statsRes.ok) {
          setStats(statsRes.data);
        } else {
          throw new Error(statsRes.message || "Dashboard stats unavailable");
        }

        if (userRes.data?.user) setUser(userRes.data.user);
        if (custRes.ok) setCustomers(custRes.customers ?? []);
      } catch (err: any) {
        if (cancelled) return;
        console.error("Failed to fetch customer data:", err);
        const msg =
          err?.response?.status === 401
            ? "Session expired. Please log in again from the main dashboard."
            : err?.response?.data?.message ||
              err?.message ||
              "Failed to load customer page";
        setError(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { loading, error, stats, customers, user, refetch };
}

/** Lightweight hook for pages that only need the customer list (e.g. list view). */
export function useCustomerList() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setError(null);
        const res = await customerService.getAllCustomers();
        if (cancelled) return;
        if (res.ok) setCustomers(res.customers ?? []);
        else throw new Error(res.message || "Could not load customers");
      } catch (err: any) {
        if (cancelled) return;
        setError(
          err?.response?.data?.message || err?.message || "Could not load customers"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { loading, error, customers, refetch };
}
