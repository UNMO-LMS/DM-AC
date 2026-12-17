import React, { useCallback, useRef } from "react";
import type { OverlayBalloon } from "./balloonOverlayLayout";

type Props = {
  width: number;
  height: number;
  balloons: OverlayBalloon[];
  selectedRef: number | null;
  onSelectRef: (ref: number) => void;
  readOnly?: boolean;
  onBalloonMoved?: (rowId: number, rasterX: number, rasterY: number) => void;
  onCanvasClick?: (rasterX: number, rasterY: number) => void;
};

export const BallooningSvgOverlay: React.FC<Props> = ({
  width,
  height,
  balloons,
  selectedRef,
  onSelectRef,
  readOnly = false,
  onBalloonMoved,
  onCanvasClick,
}) => {
  const dragState = useRef<{
    rowId: number;
    pointerId: number;
    moved: boolean;
  } | null>(null);

  const svgPoint = (svg: SVGSVGElement, clientX: number, clientY: number) => {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: clientX, y: clientY };
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  };

  const onKey = useCallback(
    (e: React.KeyboardEvent, ref: number) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelectRef(ref);
      }
    },
    [onSelectRef]
  );

  const onSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly || e.button !== 0) return;
    const target = e.target as Element;
    if (target.closest("[data-balloon-ref]")) return;
  };

  const onSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || !onCanvasClick) return;
    const target = e.target as Element;
    if (target.closest("[data-balloon-ref]")) return;
    const svg = e.currentTarget;
    const { x, y } = svgPoint(svg, e.clientX, e.clientY);
    onCanvasClick(x, y);
  };

  const onBalloonPointerDown = (e: React.PointerEvent, b: OverlayBalloon) => {
    e.stopPropagation();
    onSelectRef(b.ref);
    if (readOnly || !onBalloonMoved) return;
    if (e.button !== 0) return;
    dragState.current = { rowId: b.rowId, pointerId: e.pointerId, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };

  const onBalloonPointerMove = (e: React.PointerEvent, b: OverlayBalloon) => {
    const d = dragState.current;
    if (!d || d.rowId !== b.rowId || d.pointerId !== e.pointerId) return;
    d.moved = true;
    e.stopPropagation();
    const svg = (e.currentTarget as SVGElement).ownerSVGElement;
    if (!svg || !onBalloonMoved) return;
    const { x, y } = svgPoint(svg, e.clientX, e.clientY);
    onBalloonMoved(b.rowId, x, y);
  };

  const onBalloonPointerUp = (e: React.PointerEvent, b: OverlayBalloon) => {
    const d = dragState.current;
    if (!d || d.rowId !== b.rowId) return;
    e.stopPropagation();
    dragState.current = null;
  };

  return (
    <svg
      className="absolute left-0 top-0 h-full w-full"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label="Balloons"
      data-testid="ballooning-svg-overlay"
      style={{ pointerEvents: readOnly ? "none" : "auto", cursor: readOnly ? undefined : "crosshair" }}
      onPointerDown={onSvgPointerDown}
      onClick={onSvgClick}
    >
      {balloons.map((b) => {
        const selected = selectedRef === b.ref;
        const stroke = b.generated ? "#756f6b" : "#A00000";
        const strokeDash = b.generated ? "5 4" : undefined;
        const fill = selected ? "#fff5f5" : "white";
        return (
          <g key={b.rowId}>
            {b.whiteout ? (
              <circle
                cx={b.whiteout.cx}
                cy={b.whiteout.cy}
                r={b.whiteout.radius}
                fill="#ffffff"
                stroke="#ffffff"
                strokeWidth={2}
                data-testid={`balloon-whiteout-${b.ref}`}
              />
            ) : null}
            <g
              className={readOnly ? "pointer-events-auto cursor-pointer" : "pointer-events-auto cursor-grab active:cursor-grabbing"}
              data-balloon-ref={b.ref}
              tabIndex={0}
              role="button"
              aria-label={`Balloon ${b.ref}`}
              aria-pressed={selected}
              onClick={(e) => {
                e.stopPropagation();
                onSelectRef(b.ref);
              }}
              onKeyDown={(e) => onKey(e, b.ref)}
              onPointerDown={(e) => onBalloonPointerDown(e, b)}
              onPointerMove={(e) => onBalloonPointerMove(e, b)}
              onPointerUp={(e) => onBalloonPointerUp(e, b)}
              onPointerCancel={(e) => onBalloonPointerUp(e, b)}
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
          </g>
        );
      })}
    </svg>
  );
};
