import type { ReactNode, RefObject } from "react";
import { AppAnchoredPanel } from "../ui/anchored-select";

type Props = {
  anchorRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  maxHeight?: number;
  align?: "left" | "right";
  minPanelWidth?: number;
  maxPanelWidth?: number;
  panelRole?: "listbox" | "menu";
  exitMs?: number;
};

/** @deprecated Prefer `AppAnchoredPanel` — thin quotation alias. */
export function QuotationAnchoredMenu(props: Props) {
  return <AppAnchoredPanel {...props} />;
}
