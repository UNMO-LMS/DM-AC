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
        const stroke = "#A30D19";
        const fill = "#A30D19";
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
            {selected ? (
              <circle className="ui-balloon-ring" cx={b.cx} cy={b.cy} r={b.radius + 5} fill="none" stroke="#A30D19" strokeOpacity={0.35} strokeWidth={3} />
            ) : null}
            <circle
              className={selected ? "ui-balloon ui-balloon-on" : "ui-balloon"}
              cx={b.cx}
              cy={b.cy}
              r={b.radius}
              fill={fill}
              stroke={selected ? "#F59CA3" : "#ffffff"}
              strokeWidth={selected ? 3 : 1.4}
            />
            <text
              x={b.cx}
              y={b.cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.max(10, b.radius * 0.85)}
              fontWeight={700}
              fill="#ffffff"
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
