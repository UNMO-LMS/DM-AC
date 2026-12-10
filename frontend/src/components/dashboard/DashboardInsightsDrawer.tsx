import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import drawerIcon from "../../assets/drawer.svg";

type InsightsDrawerContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  title: string;
};

const InsightsDrawerContext = createContext<InsightsDrawerContextValue | null>(null);

function useInsightsDrawer(): InsightsDrawerContextValue {
  const ctx = useContext(InsightsDrawerContext);
  if (!ctx) {
    throw new Error("InsightsDrawerTrigger must be used inside DashboardInsightsDrawer");
  }
  return ctx;
}

export interface DashboardInsightsDrawerProps {
  title: string;
  subtitle?: string;
  /** Panel body (sidebar cards) shown when open. */
  panel: React.ReactNode;
  /** Page content; place {@link InsightsDrawerTrigger} here. */
  children: React.ReactNode;
}

function measureHeaderBottom(): number {
  const header = document.querySelector("header");
  if (!header) return 72;
  return Math.round(header.getBoundingClientRect().bottom);
}

/** Opens Job Insights (or other dashboard) side panel — place in page layout where it should sit. */
export function InsightsDrawerTrigger({
  className = "",
}: {
  className?: string;
}) {
  const { open, setOpen, title } = useInsightsDrawer();
  if (open) return null;

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={`inline-flex items-center justify-center shrink-0 rounded-md shadow-md transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A00000] focus-visible:ring-offset-2 ${className}`}
      aria-label={`Open ${title}`}
      title={title}
    >
      <img src={drawerIcon} alt="" width={28} height={28} className="block w-7 h-7" />
    </button>
  );
}

/**
 * Slide-over panel for dashboard "insights" sidebars (Today, Recent Activity, Top entities).
 * Use {@link InsightsDrawerTrigger} in the page layout for placement (not fixed to viewport).
 */
export const DashboardInsightsDrawer: React.FC<DashboardInsightsDrawerProps> = ({
  title,
  subtitle = "Live performance & quick status updates.",
  panel,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const [panelTop, setPanelTop] = useState(72);
  const [isMobileSheet, setIsMobileSheet] = useState(false);

  const syncLayout = useCallback(() => {
    setPanelTop(measureHeaderBottom());
    setIsMobileSheet(window.matchMedia("(max-width: 639px)").matches);
  }, []);

  useLayoutEffect(() => {
    syncLayout();
    window.addEventListener("resize", syncLayout);
    return () => window.removeEventListener("resize", syncLayout);
  }, [syncLayout]);

  useLayoutEffect(() => {
    if (!open) return;
    syncLayout();
  }, [open, syncLayout]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const ctxValue: InsightsDrawerContextValue = {
    open,
    setOpen,
    title,
  };

  return (
    <InsightsDrawerContext.Provider value={ctxValue}>
      {children}
      {open &&
        createPortal(
          <>
            <div
              role="presentation"
              className="fixed inset-0 z-[100]"
              style={{
                background: "#000000C7",
                backdropFilter: "blur(4px)",
                WebkitBackdropFilter: "blur(4px)",
              }}
              onClick={() => setOpen(false)}
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={title}
              className={[
                "fixed z-[101] flex flex-col bg-white shadow-2xl overflow-hidden",
                "animate-in slide-in-from-right fade-in duration-300",
                isMobileSheet
                  ? "inset-x-0 bottom-0 max-h-[min(92dvh,1208px)] rounded-t-[19px] border-t border-[#E2E8F0]"
                  : "right-0 rounded-l-[19px] border-l border-[#E2E8F0] w-[min(460px,calc(100vw-1.5rem))] max-w-[460px]",
              ].join(" ")}
              style={
                isMobileSheet
                  ? undefined
                  : {
                      top: panelTop,
                      bottom: 0,
                      maxHeight: `min(1208px, calc(100dvh - ${panelTop}px))`,
                    }
              }
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-4 sm:px-5 pt-4 pb-3 border-b border-gray-100">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 pr-1">
                    <h2 className="text-base sm:text-lg font-bold text-gray-900 tracking-tight leading-snug">
                      {title}
                    </h2>
                    <p className="text-xs sm:text-sm text-gray-500 mt-0.5 leading-snug">{subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="hidden sm:inline-flex text-[11px] font-medium text-gray-400 border border-gray-200 rounded-md px-2 py-0.5">
                      ESC
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="p-1.5 sm:p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
                      aria-label="Close panel"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
              <div
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 sm:px-4 pb-5 pt-1"
                style={{ WebkitOverflowScrolling: "touch" }}
              >
                {panel}
              </div>
            </aside>
          </>,
          document.body
        )}
    </InsightsDrawerContext.Provider>
  );
};
