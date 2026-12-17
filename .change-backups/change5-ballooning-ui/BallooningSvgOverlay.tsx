import React, { useCallback } from "react";
import type { OverlayBalloon } from "./balloonOverlayLayout";

type Props = {
  width: number;
  height: number;
  balloons: OverlayBalloon[];
  selectedRef: number | null;
  onSelectRef: (ref: number) => void;
};

export const BallooningSvgOverlay: React.FC<Props> = ({ width, height, balloons, selectedRef, onSelectRef }) => {
  const onKey = useCallback(
    (e: React.KeyboardEvent, ref: number) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelectRef(ref);
      }
    },
    [onSelectRef]
  );

  return (
    <svg
      className="pointer-events-none absolute left-0 top-0 h-full w-full"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label="Balloons"
      data-testid="ballooning-svg-overlay"
    >
      {balloons.map((b) => {
        const selected = selectedRef === b.ref;
        const stroke = b.generated ? "#756f6b" : "#A00000";
        const strokeDash = b.generated ? "5 4" : undefined;
        const fill = selected ? "#fff5f5" : "white";
        return (
          <g
            key={b.rowId}
            className="pointer-events-auto cursor-pointer"
            data-balloon-ref={b.ref}
            tabIndex={0}
            role="button"
            aria-label={`Balloon ${b.ref}`}
            aria-pressed={selected}
            onClick={() => onSelectRef(b.ref)}
            onKeyDown={(e) => onKey(e, b.ref)}
          >
            <line
              x1={b.cx}
              y1={b.cy}
              x2={b.anchorX}
              y2={b.anchorY}
              stroke={stroke}
              strokeWidth={1.2}
              className="dark:opacity-80"
            />
            <circle cx={b.anchorX} cy={b.anchorY} r={3} fill={stroke} />
            <circle
              cx={b.cx}
              cy={b.cy}
              r={b.radius}
              fill={fill}
              stroke={stroke}
              strokeWidth={selected ? 2.4 : 1.8}
              strokeDasharray={strokeDash}
              className="dark:fill-[#1f1c1b]"
            />
            <text
              x={b.cx}
              y={b.cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.max(10, b.radius * 0.85)}
              fontWeight={700}
              fill={stroke}
              className="select-none"
            >
              {b.ref}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
