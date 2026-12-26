import { motion, useReducedMotion } from "motion/react";
import { Hand, Pencil } from "lucide-react";
import type { ExtensionCanvasMode } from "./extensionCanvas.types";

const ITEMS = [
  { value: "hand" as const, label: "Hand", Icon: Hand },
  { value: "edit" as const, label: "Edit", Icon: Pencil },
];
const layoutSpring = { type: "spring" as const, bounce: 0.12, damping: 34, stiffness: 420 };

type Props = { value: ExtensionCanvasMode; onChange: (value: ExtensionCanvasMode) => void };

export function ExtensionModeToolbar({ value, onChange }: Props) {
  const reduceMotion = useReducedMotion() ?? false;
  const loop = (duration: number) => ({
    duration,
    ease: "easeInOut" as const,
    repeat: 0,
  });

  return (
    <div className="extension-halo" role="group" aria-label="Canvas mode">
      <div className="extension-halo__glow" aria-hidden>
        <motion.span
          className="extension-halo__blob extension-halo__blob--cool"
          animate={reduceMotion ? undefined : { left: ["-5%", "75%", "-5%"] }}
          transition={loop(6)}
        />
        <motion.span
          className="extension-halo__blob extension-halo__blob--warm"
          animate={reduceMotion ? undefined : { left: ["65%", "10%", "65%"] }}
          transition={loop(5)}
        />
      </div>
      <div className="extension-halo__track">
        {ITEMS.map(({ value: item, label, Icon }) => (
          <button key={item} type="button" aria-pressed={item === value} onClick={() => onChange(item)}>
            {item === value ? (
              <motion.span
                layoutId="extension-halo-thumb"
                className="extension-halo__thumb"
                transition={reduceMotion ? { duration: 0 } : layoutSpring}
              />
            ) : null}
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}