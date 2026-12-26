import axios from "axios";

/** Shared API client — sends session cookies for dashboard auth. */
export const api = axios.create({
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

api.interceptors.response.use(
  (res) => {
    const method = String(res.config.method || "get").toLowerCase();
    if (method !== "get" && method !== "head" && typeof window !== "undefined") {
      try {
        if (window.self !== window.top) {
          window.parent.postMessage(
            { type: "mrp-embed-saved", url: res.config.url || "" },
            window.location.origin
          );
        }
      } catch {
        /* parent is unavailable */
      }
    }
    return res;
  },
  (err) => {
    const code = err?.response?.data?.code;
    if (err?.response?.status === 401 && code === "MACHINIST_SESSION_EXPIRED") {
      try {
        sessionStorage.removeItem("machinistTerminalMachineId");
        sessionStorage.removeItem("machinistTerminalExpiresAt");
        sessionStorage.removeItem("machinistTerminalSessionKind");
      } catch {
        /* ignore */
      }
      const path = window.location.pathname || "";
      if (path.includes("/machinist-portal") && !path.endsWith("/machinist-portal")) {
        window.location.replace("/app/machinist-portal");
      }
    }
    return Promise.reject(err);
  }
);
