import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const ITEMS = [
  { value: "fit", label: "Dono" },
  { value: "quotation", label: "Quotation" },
  { value: "sales-order", label: "Sales Order" },
];

export function ExtensionViewTabs() {
  const [value, setValue] = useState("fit");
  const reduced = useReducedMotion();

  return (
    <div className="extension-tabs" role="group" aria-label="Focus screen">
      {ITEMS.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={item.value === value}
          onClick={() => {
            setValue(item.value);
            window.dispatchEvent(new CustomEvent("mrp-extension-zoom", { detail: item.value }));
          }}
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