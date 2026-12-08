import {
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useFloating,
  type Placement,
} from "@floating-ui/react";
import { useMemo } from "react";

export type AnchoredAlign = "left" | "right";

export type UseAppAnchoredFloatingOptions = {
  isOpen: boolean;
  align?: AnchoredAlign;
  maxHeight?: number;
  minPanelWidth?: number;
  maxPanelWidth?: number;
  /** When true, panel width grows with content between trigger width and maxPanelWidth. */
  listboxGrow?: boolean;
};

export function useAppAnchoredFloating({
  isOpen,
  align = "left",
  maxHeight = 280,
  minPanelWidth = 0,
  maxPanelWidth = 420,
  listboxGrow = false,
}: UseAppAnchoredFloatingOptions) {
  const placement: Placement = align === "right" ? "bottom-end" : "bottom-start";

  const middleware = useMemo(
    () => [
      offset(8),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, elements, availableHeight }) {
          const refW = rects.reference.width;
          const viewportMaxW = typeof window !== "undefined" ? Math.max(240, window.innerWidth - 16) : 400;
          const baseW = Math.min(Math.max(refW, minPanelWidth), viewportMaxW);
          const maxH = Math.min(maxHeight, availableHeight);
          const styles = elements.floating.style;

          if (listboxGrow) {
            const maxW = Math.min(maxPanelWidth, viewportMaxW);
            styles.width = "max-content";
            styles.minWidth = `${Math.min(baseW, viewportMaxW)}px`;
            styles.maxWidth = `${maxW}px`;
          } else {
            styles.width = `${baseW}px`;
            styles.minWidth = "";
            styles.maxWidth = `${viewportMaxW}px`;
          }
          styles.maxHeight = `${Math.max(120, maxH)}px`;
        },
      }),
    ],
    [maxHeight, minPanelWidth, maxPanelWidth, listboxGrow]
  );

  const {
    refs,
    floatingStyles,
    placement: resolvedPlacement,
    update,
    x,
    y,
    strategy,
    isPositioned,
  } = useFloating({
    open: isOpen,
    placement,
    strategy: "fixed",
    transform: false,
    middleware,
    whileElementsMounted: isOpen ? autoUpdate : undefined,
  });

  const flipUp = resolvedPlacement.startsWith("top");

  return { refs, floatingStyles, flipUp, update, x, y, strategy, isPositioned };
}