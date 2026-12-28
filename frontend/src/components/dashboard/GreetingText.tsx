import { useRef } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Vertical cut reveal: har letter neeche se nikalta hai, beech se shuru ho kar */
export function CutReveal({ text }: { text: string }) {
  const still = useReducedMotion();
  if (still) return <>{text}</>;
  const letters = Array.from(text);
  const center = (letters.length - 1) / 2;

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {letters.map((ch, i) => (
          <span key={`${i}-${ch}`} className="inline-block overflow-hidden pb-1 align-bottom">
            <motion.span
              className="inline-block"
              initial={{ y: "110%" }}
              animate={{ y: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 20, delay: Math.abs(i - center) * 0.04 }}
            >
              {ch === " " ? "\u00a0" : ch}
            </motion.span>
          </span>
        ))}
      </span>
    </>
  );
}

const RADIUS = 60;

/** Cursor ke qareeb wale letters bare aur gulabi ho jate hain */
export function ProximityText({ text }: { text: string }) {
  const still = useReducedMotion();
  const letters = useRef<(HTMLSpanElement | null)[]>([]);

  const paint = (x: number, y: number) => {
    letters.current.forEach((el) => {
      if (!el) return;
      const box = el.getBoundingClientRect();
      const distance = Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2));
      const near = Math.exp(-((distance / (RADIUS / 2)) ** 2) / 2);
      el.style.transform = `scale(${1 + near * 0.35})`;
      el.style.color = near > 0.05 ? `color-mix(in srgb, #fda4af ${Math.round(near * 100)}%, #fff)` : "";
    });
  };

  if (still) return <>{text}</>;
  let index = 0;

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" onPointerMove={(e) => paint(e.clientX, e.clientY)} onPointerLeave={() => paint(-999, -999)}>
        {text.split(" ").map((word, w) => (
          <span key={w}>
            <span className="inline-block whitespace-nowrap">
              {Array.from(word).map((ch) => {
                const i = index++;
                return (
                  <span key={i} ref={(el) => { letters.current[i] = el; }} className="inline-block transition-transform duration-100">
                    {ch}
                  </span>
                );
              })}
            </span>{" "}
          </span>
        ))}
      </span>
    </>
  );
}