import { motion, useReducedMotion } from "motion/react";
import type { ExtensionView } from "./extensionCanvas.types";

const ITEMS: { value: ExtensionView; label: string }[] = [
  { value: "fit", label: "Both" },
  { value: "quotation", label: "Quotation" },
  { value: "sales-order", label: "Sales Order" },
];

type Props = {
  value: ExtensionView | null;
  pages: { key: string; title: string }[];
  onChange: (value: ExtensionView) => void;
};

export function ExtensionViewTabs({ value, pages, onChange }: Props) {
  const reduced = useReducedMotion();

  return (
    <div className="extension-tabs" role="group" aria-label="Focus screen">
      {[...ITEMS, ...pages.map((page) => ({ value: page.key, label: page.title }))].map((item, index) => (
        <button
          key={item.value}
          type="button"
          title={index < ITEMS.length ? `Shortcut: ${index + 1}` : item.label}
          aria-pressed={item.value === value}
          onClick={() => onChange(item.value)}
        >
          {item.value === value ? (
            <motion.span
              layoutId="extension-tab-plate"
              className="extension-tabs__plate"
              transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 620, damping: 42, mass: 0.35 }}
            />
          ) : null}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
