import { useState } from "react";
import "./gradientBg.css";

/** Blurred circles jo aahista ghoomte hain (animated-gradient-with-svg jaisa) */
export function GradientBg({ colors }: { colors: string[] }) {
  // random values sirf ek dafa, taake re-render par circles jump na karein
  const [circles] = useState(() =>
    colors.map((color) => ({
      color,
      style: {
        top: `${Math.random() * 50}%`,
        left: `${Math.random() * 50}%`,
        width: `${70 + Math.random() * 60}%`,
        "--tx-1": Math.random() - 0.5,
        "--ty-1": Math.random() - 0.5,
        "--tx-2": Math.random() - 0.5,
        "--ty-2": Math.random() - 0.5,
        "--tx-3": Math.random() - 0.5,
        "--ty-3": Math.random() - 0.5,
      } as React.CSSProperties,
    })),
  );

  return (
    <span className="gradient-bg" aria-hidden="true">
      {circles.map((c, i) => (
        <svg key={i} viewBox="0 0 100 100" style={c.style}>
          <circle cx="50" cy="50" r="50" fill={c.color} />
        </svg>
      ))}
    </span>
  );
}
