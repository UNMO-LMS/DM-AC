import React, { useSyncExternalStore } from "react";
import { Button } from "antd";
import { WifiOff } from "lucide-react";
import toast from "react-hot-toast";

const subscribe = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

/** Covers the messages while the browser is offline. The list stays mounted, so the scroll place is kept. */
export const OfflineGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      {children}
      {!online && (
        <div role="status" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 p-6 text-center bg-[var(--tc-canvas)]">
          <span className="w-10 h-10 mb-1 flex items-center justify-center rounded-lg bg-[var(--tc-surface)] border border-[var(--tc-border)] text-[var(--tc-heading)]">
            <WifiOff className="w-5 h-5" />
          </span>
          <p className="text-base font-semibold text-[var(--tc-heading)]">No Internet Connection</p>
          <p className="max-w-xs text-sm text-[var(--tc-muted)]">It seems you are offline. Check your internet connection and try again.</p>
          <Button
            type="primary"
            size="small"
            className="mt-2"
            onClick={() => {
              if (!navigator.onLine) toast.error("Still offline", { id: "tc-offline" });
              else window.dispatchEvent(new Event("online"));
            }}
          >
            Try Again
          </Button>
        </div>
      )}
    </div>
  );
};
