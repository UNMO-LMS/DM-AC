import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { notifyAuthLogout } from "../lib/profileSync";
import {
  clearTerminalSession,
  isTerminalSessionExpired,
  readTerminalSession,
} from "../pages/machinistPortal/shopFloor/terminalSession";

/**
 * Absolute 5-minute TTL for machinist terminal sessions.
 * On expiry: logout + return to live shop-floor login.
 */
export function useMachinistTerminalSession() {
  const navigate = useNavigate();

  useEffect(() => {
    const session = readTerminalSession();
    if (!session) return;

    const expire = async () => {
      clearTerminalSession();
      try {
        await api.post("/api/auth/logout", {});
      } catch {
        /* ignore */
      }
      notifyAuthLogout();
      navigate("/machinist-portal", { replace: true });
    };

    if (isTerminalSessionExpired()) {
      void expire();
      return;
    }

    const remaining = Math.max(0, session.expiresAt - Date.now());
    const timer = window.setTimeout(() => void expire(), remaining);

    const onFocus = () => {
      if (isTerminalSessionExpired()) void expire();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [navigate]);
}
