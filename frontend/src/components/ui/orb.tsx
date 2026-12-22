"use client";
// Orb (Halaska Kit) - agent activity indicator
import { createContext, useContext, type CSSProperties } from "react";

type Theme = "light" | "dark";
export type OrbVariant = "pulse" | "orbit" | "sweep" | "globe" | "spark";

const ThemeContext = createContext<Theme>("light");
const AccentContext = createContext<string | null>(null);

const tokens = {
  radius: { pill: 999 },
  type: { sm: { fontSize: 12, lineHeight: 1.55, letterSpacing: "0.01em" } },
  font: {
    sans: "var(--halaska-sans, 'Geist'), -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  light: {
    bgElevated: "#ffffff", borderSubtle: "#eeeeee", textSecondary: "#888888", shadow: "rgba(0,0,0,0.04)",
    accent: "#8b5cf6", accentText: "#8b5cf6", accentHover: "#7c3aed", accentBg: "#f5f3ff",
  },
  dark: {
    bgElevated: "#2a2a2a", borderSubtle: "#2f2f2f", textSecondary: "#999999", shadow: "rgba(0,0,0,0.2)",
    accent: "#a78bfa", accentText: "#a78bfa", accentHover: "#8b5cf6", accentBg: "rgba(167,139,250,0.12)",
  },
};

const motion = {
  smooth: "var(--halaska-t-smooth, 0.35s)",
  easeInOut: "var(--halaska-e-inout, cubic-bezier(0.4, 0, 0.2, 1))",
};

// Palette with accent overrides applied
function usePal(theme: Theme) {
  const accent = useContext(AccentContext);
  const base = theme === "dark" ? tokens.dark : tokens.light;
  if (!accent || accent === base.accent) return base;
  const r = parseInt(accent.slice(1, 3), 16),
    g = parseInt(accent.slice(3, 5), 16),
    b = parseInt(accent.slice(5, 7), 16);
  const hover = [r, g, b].map((v) => Math.max(0, v - 30).toString(16).padStart(2, "0")).join("");
  return {
    ...base,
    accent,
    accentText: accent,
    accentHover: `#${hover}`,
    accentBg: `rgba(${r},${g},${b},${theme === "dark" ? 0.12 : 0.08})`,
  };
}

const ORB_STAGE = 24;

const ORB_TASKS: Record<OrbVariant, string> = {
  pulse: "Thinking",
  orbit: "Searching",
  sweep: "Writing",
  globe: "Planning",
  spark: "Waiting",
};

const ORB_LATTICE = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3) }));
const ORB_RING = Array.from({ length: 8 }, (_, i) => i);

const SPARK: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 15,
  lineHeight: 1,
};

interface OrbProps {
  variant?: OrbVariant;
  size?: number;
  label?: string;
  pill?: boolean;
  color?: string;
  theme?: Theme;
  style?: CSSProperties;
}

function Orb({ variant = "pulse", size = 20, label, pill, color, theme: tp, style: sp }: OrbProps) {
  const ctx = useContext(ThemeContext);
  const theme = tp || ctx;
  const pal = usePal(theme);
  const text = label || `${ORB_TASKS[variant] || "Working"}\u2026`;

  let cells = null;
  if (variant === "pulse" || variant === "sweep") {
    // 3x3 lattice: radial wavefront (pulse) or left-to-right band (sweep)
    cells = ORB_LATTICE.map(({ x, y }) => {
      const delay = variant === "pulse" ? Math.hypot(x - 1, y - 1) * 1462 : x * 1238;
      return (
        <span
          key={`${x}${y}`}
          style={{
            position: "absolute", left: x * 8 + 1.5, top: y * 8 + 1.5, width: 5, height: 5, borderRadius: 0,
            background: "currentColor", opacity: 0.5, transform: "scale(1)",
            animation: `halaska-orb-shimmer 9s ${motion.easeInOut} ${Math.round((x + y) * 630)}ms infinite`,
          }}
        />
      );
    });
  } else if (variant === "orbit") {
    // Ring of 8: negative delays turn one swell into a comet chase
    cells = ORB_RING.map((i) => {
      const a = (i / 8) * Math.PI * 2;
      return (
        <span
          key={i}
          style={{
            position: "absolute", width: 3.5, height: 3.5, borderRadius: 2,
            left: 12 + Math.cos(a) * 9 - 1.75, top: 12 + Math.sin(a) * 9 - 1.75,
            background: "currentColor", opacity: 0.2, transform: "scale(0.5)",
            animation: `halaska-orb-swell 1.4s ${motion.easeInOut} ${-(i / 8) * 1.4}s infinite`,
          }}
        />
      );
    });
  } else if (variant === "globe") {
    // Dots share one elliptical track: reads as a flattened globe spinning
    cells = ORB_RING.map((i) => (
      <span
        key={i}
        style={{
          position: "absolute", left: 10.25, top: 10.25, width: 3.5, height: 3.5, borderRadius: 2,
          background: "currentColor",
          animation: `halaska-orb-globe 3.2s linear ${-(i / 8) * 3.2}s infinite`,
        }}
      />
    ));
  } else if (variant === "spark") {
    cells = (
      <>
        <span style={{ ...SPARK, animation: `halaska-orb-spark 2.4s ${motion.easeInOut} infinite` }}>{"\u2726"}</span>
        <span style={{ ...SPARK, opacity: 0, animation: "halaska-star-burst 2.4s ease-out infinite" }}>{"\u2726"}</span>
      </>
    );
  }

  const glyph = (
    <span
      data-halaska-orb=""
      role={pill ? undefined : "img"}
      aria-label={pill ? undefined : text}
      aria-hidden={pill ? true : undefined}
      style={{
        position: "relative", display: "inline-block", width: size, height: size, flexShrink: 0,
        color: color || pal.textSecondary,
        transition: `color ${motion.smooth} ${motion.easeInOut}`,
        ...(pill ? undefined : sp),
      }}
    >
      <span
        style={{
          position: "absolute", left: 0, top: 0, width: ORB_STAGE, height: ORB_STAGE,
          transform: `scale(${size / ORB_STAGE})`, transformOrigin: "top left",
        }}
      >
        {cells}
      </span>
    </span>
  );

  if (!pill) return glyph;
  return (
    <span
      style={{
        display: "inline-flex", alignItems: "center", gap: 7, height: 30, padding: "0 12px 0 6px",
        borderRadius: tokens.radius.pill, background: pal.bgElevated,
        boxShadow: `0 0 0 1px ${pal.borderSubtle}, 0 1px 2px ${pal.shadow}`,
        fontFamily: tokens.font.sans,
        transition: `background ${motion.smooth} ${motion.easeInOut}, box-shadow ${motion.smooth} ${motion.easeInOut}`,
        ...sp,
      }}
    >
      {glyph}
      <span style={{ ...tokens.type.sm, color: pal.textSecondary, whiteSpace: "nowrap" }}>{text}</span>
    </span>
  );
}

export default Orb;
