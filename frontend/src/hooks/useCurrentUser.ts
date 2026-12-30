import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { listenToAuthLogout, listenToProfileUpdates } from "../lib/profileSync";
import { shareInFlight } from "../lib/shareInFlight";

export type CurrentUserRole = "director" | "admin" | "accountant" | "machinist";

export interface CurrentUser {
  id: number;
  fullName: string;
  email?: string;
  profileImage?: string | null;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  role: CurrentUserRole;
  canManageEmailNotifications?: boolean;
  mustChangePassword?: boolean;
  alsoMachinistApproved?: boolean;
}

export function useCurrentUser() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);

  // Version counter: incremented on every optimistic update. If the silent
  // background refetch resolves AFTER a newer optimistic update was applied,
  // we discard its result so the stale server response never overwrites the
  // correct optimistic state. This is the fix for the "avatar reverts" race.
  const updateVersionRef = useRef(0);

  // Debounce timer for the silent background refetch so that rapid successive
  // profileSync events don't fire multiple simultaneous GET /api/auth/me calls.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refetch = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError(null);
    try {
      // Many components mount useCurrentUser together — share one request between them.
      const res = await shareInFlight("auth/me", () =>
        api.get("/api/auth/me").then((r) => ({ data: r.data }))
      );
      if (!res.data?.ok || !res.data.user) {
        setUser(null);
        setError("Not signed in");
        return;
      }
      setUser(res.data.user as CurrentUser);
    } catch (err: any) {
      setUser(null);
      setError(err?.response?.data?.message || err?.message || "Failed to load current user");
    } finally {
      setLoading(false);
    }
  }, []);

  // A silent refetch that only applies its result if no newer optimistic update
  // has been written since the request was dispatched. This prevents the classic
  // "avatar reverts" bug where the DB hasn't fully committed yet when the ME
  // endpoint is hit, causing it to return the old avatar URL.
  const silentRefetchGuarded = useCallback(() => {
    const versionAtDispatch = updateVersionRef.current;

    // Clear any pending debounce; we only want one background call at a time.
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.get("/api/auth/me");
        if (!res.data?.ok || !res.data.user) return;
        // Only apply if no newer optimistic update has landed since we fired.
        if (updateVersionRef.current === versionAtDispatch) {
          setUser(res.data.user as CurrentUser);
        }
      } catch {
        // silent — do not clear optimistic state on network error
      }
    }, 350); // 350 ms debounce gives the DB write time to commit
  }, []);

  useEffect(() => {
    refetch();

    const stopProfileUpdates = listenToProfileUpdates((update) => {
      // Step 1: Apply the optimistic update immediately ONLY if update belongs to the current logged-in user!
      if (update) {
        setUser((prev) => {
          if (!prev) return null;
          // If update specifies a target userId and it is NOT for the current logged-in user, ignore it.
          if (update.userId != null && String(update.userId) !== String(prev.id)) {
            return prev;
          }
          updateVersionRef.current += 1;
          silentRefetchGuarded();
          return {
            ...prev,
            fullName: update.fullName ?? prev.fullName,
            profileImage: update.avatarUrl !== undefined ? update.avatarUrl : prev.profileImage,
            avatarUrl: update.avatarUrl !== undefined ? update.avatarUrl : prev.avatarUrl,
            avatarPresetId:
              update.avatarPresetId !== undefined ? update.avatarPresetId : prev.avatarPresetId,
          };
        });
      } else {
        silentRefetchGuarded();
      }
    });

    const stopAuthLogout = listenToAuthLogout(() => {
      setUser(null);
      setError("Not signed in");
      const path = window.location.pathname || "";
      const onMachinistPortal = path.includes("/machinist-portal");
      window.location.replace(onMachinistPortal ? "/app/machinist-portal" : "/app/login");
    });

    return () => {
      stopProfileUpdates();
      stopAuthLogout();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [refetch, silentRefetchGuarded]);

  return { user, loading, error, refetch };
}
