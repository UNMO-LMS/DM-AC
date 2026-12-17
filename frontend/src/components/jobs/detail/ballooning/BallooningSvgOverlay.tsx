import React, { useCallback, useRef } from "react";
import type { OverlayBalloon } from "./balloonOverlayLayout";
import { BALLOON_FILL, BALLOON_STROKE, BALLOON_TEXT } from "./balloonOverlayLayout";

type Props = {
  width: number;
  height: number;
  balloons: OverlayBalloon[];
  selectedRef: number | null;
  onSelectRef: (ref: number) => void;
  onOpenMeasurements?: (ref: number) => void;
  /** Full lock (final / extraction). */
  readOnly?: boolean;
  /** When true, balloons can be selected but not dragged. */
  disableDrag?: boolean;
  /** When true, empty-canvas click does not add a point balloon. */
  disableCanvasAdd?: boolean;
  /** Region box modes: empty-area drag reports a raster rect. */
  regionMode?: boolean;
  onRegionDrawn?: (rect: { x: number; y: number; width: number; height: number }) => void;
  onBalloonMoved?: (rowId: number, rasterX: number, rasterY: number) => void;
  onCanvasClick?: (rasterX: number, rasterY: number) => void;
  /** Pending link/add balloons shown dashed until Apply. */
  pendingBalloons?: Array<{
    key: string;
    ref: number;
    cx: number;
    cy: number;
    radius: number;
    anchorX: number;
    anchorY: number;
  }>;
};

const DRAG_THRESHOLD_PX = 4;
/** Hide leader when balloon already sits beside the measurement. */
const LEADER_MIN_GAP_PX = 18;

export const BallooningSvgOverlay: React.FC<Props> = ({
  width,
  height,
  balloons,
  selectedRef,
  onSelectRef,
  onOpenMeasurements,
  readOnly = false,
  disableDrag = false,
  disableCanvasAdd = false,
  regionMode = false,
  onRegionDrawn,
  onBalloonMoved,
  onCanvasClick,
  pendingBalloons = [],
}) => {
  const dragState = useRef<{
    rowId: number;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const regionState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const [regionPreview, setRegionPreview] = React.useState<{
    x: number;
    y: number;
    w: number;
    h: number;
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

  const onSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || disableCanvasAdd || regionMode || !onCanvasClick) return;
    const target = e.target as Element;
    if (target.closest("[data-balloon-ref]")) return;
    const svg = e.currentTarget;
    const { x, y } = svgPoint(svg, e.clientX, e.clientY);
    onCanvasClick(x, y);
  };

  const onBalloonPointerDown = (e: React.PointerEvent, b: OverlayBalloon) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0 || readOnly) return;
    // In region mode, balloon click only selects (needed for Link measurement).
    if (regionMode || disableDrag) {
      onSelectRef(b.ref);
      return;
    }
    dragState.current = {
      rowId: b.rowId,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onBalloonPointerMove = (e: React.PointerEvent, b: OverlayBalloon) => {
    const d = dragState.current;
    if (!d || d.rowId !== b.rowId || d.pointerId !== e.pointerId) return;
    if (readOnly || disableDrag || !onBalloonMoved) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.moved && dist < DRAG_THRESHOLD_PX) return;
    if (!d.moved) {
      d.moved = true;
      onSelectRef(b.ref);
    }
    e.stopPropagation();
    const svg = (e.currentTarget as SVGElement).ownerSVGElement;
    if (!svg) return;
    const { x, y } = svgPoint(svg, e.clientX, e.clientY);
    onBalloonMoved(b.rowId, x, y);
  };

  const onBalloonPointerUp = (e: React.PointerEvent, b: OverlayBalloon) => {
    const d = dragState.current;
    if (!d || d.rowId !== b.rowId) return;
    e.stopPropagation();
    if (!d.moved) onSelectRef(b.ref);
    dragState.current = null;
    try {
      (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onRegionPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!regionMode || readOnly || !onRegionDrawn) return;
    if (e.button !== 0) return;
    const target = e.target as Element;
    if (target.closest("[data-balloon-ref]")) return;
    const { x, y } = svgPoint(e.currentTarget, e.clientX, e.clientY);
    regionState.current = {
      pointerId: e.pointerId,
      startX: x,
      startY: y,
      curX: x,
      curY: y,
    };
    setRegionPreview({ x, y, w: 0, h: 0 });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    e.preventDefault();
  };

  const onRegionPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = regionState.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const { x, y } = svgPoint(e.currentTarget, e.clientX, e.clientY);
    d.curX = x;
    d.curY = y;
    setRegionPreview({
      x: Math.min(d.startX, d.curX),
      y: Math.min(d.startY, d.curY),
      w: Math.abs(d.curX - d.startX),
      h: Math.abs(d.curY - d.startY),
    });
  };

  const onRegionPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = regionState.current;
    if (!d || d.pointerId !== e.pointerId) return;
    regionState.current = null;
    setRegionPreview(null);
    const x0 = Math.min(d.startX, d.curX);
    const y0 = Math.min(d.startY, d.curY);
    const x1 = Math.max(d.startX, d.curX);
    const y1 = Math.max(d.startY, d.curY);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (Math.hypot(x1 - x0, y1 - y0) < 8) return;
    onRegionDrawn?.({
      x: x0,
      y: y0,
      width: x1 - x0,
      height: y1 - y0,
    });
  };

  const locked = readOnly;

  return (
    <svg
      className="absolute left-0 top-0 h-full w-full"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label="Balloons"
      data-testid="ballooning-svg-overlay"
      data-region-mode={regionMode ? "1" : "0"}
      style={{
        pointerEvents: locked ? "none" : "auto",
        cursor: regionMode ? "crosshair" : locked ? undefined : "crosshair",
      }}
      onClick={onSvgClick}
      onPointerDown={onRegionPointerDown}
      onPointerMove={onRegionPointerMove}
      onPointerUp={onRegionPointerUp}
      onPointerCancel={onRegionPointerUp}
    >
      {balloons.map((b) => {
        const selected = selectedRef === b.ref;
        const stroke = BALLOON_STROKE;
        const fill = BALLOON_FILL;
        // Leader only when balloon is clearly away from the callout; aim at left edge
        // so the segment does not cut through dimension text.
        const leaderDist = Math.hypot(b.cx - b.anchorX, b.cy - b.anchorY);
        const showLeader = leaderDist > b.radius + LEADER_MIN_GAP_PX;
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
              className={
                locked
                  ? "pointer-events-none"
                  : disableDrag || regionMode
                    ? "pointer-events-auto cursor-pointer"
                    : "pointer-events-auto cursor-grab active:cursor-grabbing"
              }
              data-balloon-ref={b.ref}
              tabIndex={0}
              role="button"
              aria-label={`Balloon ${b.ref}`}
              aria-pressed={selected}
              onKeyDown={(e) => onKey(e, b.ref)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenMeasurements?.(b.ref);
              }}
              onPointerDown={(e) => onBalloonPointerDown(e, b)}
              onPointerMove={(e) => onBalloonPointerMove(e, b)}
              onPointerUp={(e) => onBalloonPointerUp(e, b)}
              onPointerCancel={(e) => onBalloonPointerUp(e, b)}
            >
              {showLeader ? (
                <line
                  x1={b.cx + ((b.anchorX - b.cx) / leaderDist) * b.radius}
                  y1={b.cy + ((b.anchorY - b.cy) / leaderDist) * b.radius}
                  x2={b.anchorX}
                  y2={b.anchorY}
                  stroke={stroke}
                  strokeWidth={1.5}
                  strokeDasharray={undefined}
                  className="dark:opacity-90"
                />
              ) : null}
              <circle
                cx={b.cx}
                cy={b.cy}
                r={b.radius}
                fill={fill}
                stroke={stroke}
                strokeWidth={selected ? 3 : 2.5}
              />
              <text
                x={b.cx}
                y={b.cy}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(11, b.radius * 0.88)}
                fontWeight={800}
                fill={BALLOON_TEXT}
                className="select-none"
              >
                {b.ref}
              </text>
            </g>
          </g>
        );
      })}
      {pendingBalloons.map((p) => (
        <g key={`pending-${p.key}`} data-testid={`pending-balloon-${p.ref}`} opacity={0.95}>
          {(() => {
            const dist = Math.hypot(p.cx - p.anchorX, p.cy - p.anchorY);
            if (dist <= p.radius + LEADER_MIN_GAP_PX) return null;
            return (
              <line
                x1={p.cx + ((p.anchorX - p.cx) / dist) * p.radius}
                y1={p.cy + ((p.anchorY - p.cy) / dist) * p.radius}
                x2={p.anchorX}
                y2={p.anchorY}
                stroke={BALLOON_STROKE}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            );
          })()}
          <circle
            cx={p.cx}
            cy={p.cy}
            r={p.radius}
            fill={BALLOON_FILL}
            stroke={BALLOON_STROKE}
            strokeWidth={2}
            strokeDasharray="5 3"
          />
          <text
            x={p.cx}
            y={p.cy}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={Math.max(11, p.radius * 0.88)}
            fontWeight={800}
            fill={BALLOON_TEXT}
            className="select-none"
          >
            {p.ref}
          </text>
        </g>
      ))}
      {regionPreview && regionPreview.w > 2 && regionPreview.h > 2 ? (
        <rect
          x={regionPreview.x}
          y={regionPreview.y}
          width={regionPreview.w}
          height={regionPreview.h}
          fill="rgba(160,0,0,0.12)"
          stroke={BALLOON_STROKE}
          strokeWidth={2}
          strokeDasharray="6 4"
          data-testid="ballooning-region-preview"
        />
      ) : null}
    </svg>
  );
};
