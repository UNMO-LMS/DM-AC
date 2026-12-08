/**
 * Pointer-event based drag-and-drop hook for the scheduling Kanban board.
 *
 * Why pointer events instead of HTML5 drag API:
 *  - HTML5 drag creates a slow browser-rendered ghost screenshot
 *  - dragOver fires at 60fps causing React setState storms
 *  - HTML5 drag is unreliable across browsers/OS combinations
 *  - Pointer events give pixel-perfect control, smooth ghost, and zero re-render jank
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface DragState {
  assignmentId: number;
  /** Ghost element position following the cursor */
  ghostX: number;
  ghostY: number;
}

export interface DropTarget {
  machineId: number;
  beforeId: number | null;
}

interface UseDragDropOptions {
  onDrop: (assignmentId: number, machineId: number, beforeId: number | null) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

/** Registered drop zone (a card slot or column) */
interface DropZone {
  el: HTMLElement;
  machineId: number;
  beforeId: number | null;
}

const dropZones: DropZone[] = [];

/** Register a DOM element as a drop target. Returns cleanup fn. */
export function registerDropZone(
  el: HTMLElement,
  machineId: number,
  beforeId: number | null
): () => void {
  const entry: DropZone = { el, machineId, beforeId };
  dropZones.push(entry);
  return () => {
    const idx = dropZones.indexOf(entry);
    if (idx !== -1) dropZones.splice(idx, 1);
  };
}

/** Find the best drop zone for a pointer position. */
function findDropZone(clientX: number, clientY: number, draggingId?: number | null): DropZone | null {
  // 1. Identify which column zone contains the pointer
  const colZones = dropZones.filter((z) => z.beforeId == null);
  let targetCol: DropZone | null = null;

  for (const zone of colZones) {
    const rect = zone.el.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      targetCol = zone;
      break;
    }
  }

  // If pointer is slightly outside column bounds, check if it's over any card zone
  if (!targetCol) {
    for (const zone of dropZones) {
      if (zone.beforeId != null) {
        const rect = zone.el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          targetCol = colZones.find((c) => c.machineId === zone.machineId) || null;
          break;
        }
      }
    }
  }

  if (!targetCol) return null;

  const machineId = targetCol.machineId;
  const cardsInCol = dropZones
    .filter((z) => z.machineId === machineId && z.beforeId != null && z.beforeId !== draggingId)
    .sort((a, b) => a.el.getBoundingClientRect().top - b.el.getBoundingClientRect().top);

  if (!cardsInCol.length) {
    return targetCol; // empty column, drop at end (beforeId: null)
  }

  for (const zone of cardsInCol) {
    const rect = zone.el.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    if (clientY <= midY) {
      return zone; // drop before this card
    }
  }

  // Cursor is below the midpoint of the last card in this column -> drop at end of queue
  return { el: targetCol.el, machineId, beforeId: null };
}

/** Scroll overflow containers when dragging near their edges (vertical + horizontal). */
function collectScrollableAncestors(): HTMLElement[] {
  const found: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  for (const zone of dropZones) {
    let el: HTMLElement | null = zone.el;
    while (el) {
      if (seen.has(el)) break;
      seen.add(el);
      const style = window.getComputedStyle(el);
      const overflowX = style.overflowX;
      const overflowY = style.overflowY;
      const canScrollX =
        (overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay") &&
        el.scrollWidth > el.clientWidth + 2;
      const canScrollY =
        (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
        el.scrollHeight > el.clientHeight + 2;
      if (canScrollX || canScrollY) found.push(el);
      el = el.parentElement;
    }
  }

  const root = document.scrollingElement;
  if (root instanceof HTMLElement && !seen.has(root)) {
    if (root.scrollWidth > root.clientWidth + 2 || root.scrollHeight > root.clientHeight + 2) {
      found.push(root);
    }
  }

  return found;
}

function scrollStepForProximity(distanceIntoEdge: number, margin: number, maxStep: number): number {
  const t = Math.max(0, Math.min(1, distanceIntoEdge / margin));
  return Math.max(4, Math.round(maxStep * t));
}

/**
 * Auto-scroll near edges while dragging.
 * Returns true when a scroll was applied (caller can keep ticking).
 */
function autoScrollNearEdges(clientX: number, clientY: number): boolean {
  const margin = 72;
  const maxStep = 28;
  let didScroll = false;

  const nearViewportLeft = clientX < margin;
  const nearViewportRight = clientX > window.innerWidth - margin;
  const nearViewportTop = clientY < margin;
  const nearViewportBottom = clientY > window.innerHeight - margin;

  for (const el of collectScrollableAncestors()) {
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const canScrollX =
      (style.overflowX === "auto" ||
        style.overflowX === "scroll" ||
        style.overflowX === "overlay" ||
        el === document.scrollingElement) &&
      el.scrollWidth > el.clientWidth + 2;
    const canScrollY =
      (style.overflowY === "auto" ||
        style.overflowY === "scroll" ||
        style.overflowY === "overlay" ||
        el === document.scrollingElement) &&
      el.scrollHeight > el.clientHeight + 2;

    if (canScrollX) {
      let fromLeft = 0;
      let fromRight = 0;
      if (nearViewportLeft) fromLeft = Math.max(fromLeft, margin - clientX);
      if (clientX < rect.left + margin) fromLeft = Math.max(fromLeft, rect.left + margin - clientX);
      if (nearViewportRight) fromRight = Math.max(fromRight, clientX - (window.innerWidth - margin));
      if (clientX > rect.right - margin) fromRight = Math.max(fromRight, clientX - (rect.right - margin));

      if (fromLeft > 0 && el.scrollLeft > 0) {
        const step = scrollStepForProximity(fromLeft, margin, maxStep);
        const next = Math.max(0, el.scrollLeft - step);
        if (next !== el.scrollLeft) {
          el.scrollLeft = next;
          didScroll = true;
        }
      } else if (fromRight > 0 && el.scrollLeft < el.scrollWidth - el.clientWidth) {
        const step = scrollStepForProximity(fromRight, margin, maxStep);
        const maxLeft = el.scrollWidth - el.clientWidth;
        const next = Math.min(maxLeft, el.scrollLeft + step);
        if (next !== el.scrollLeft) {
          el.scrollLeft = next;
          didScroll = true;
        }
      }
    }

    if (canScrollY) {
      let fromTop = 0;
      let fromBottom = 0;
      if (nearViewportTop) fromTop = Math.max(fromTop, margin - clientY);
      if (clientY < rect.top + margin) fromTop = Math.max(fromTop, rect.top + margin - clientY);
      if (nearViewportBottom) fromBottom = Math.max(fromBottom, clientY - (window.innerHeight - margin));
      if (clientY > rect.bottom - margin) fromBottom = Math.max(fromBottom, clientY - (rect.bottom - margin));

      if (fromTop > 0 && el.scrollTop > 0) {
        const step = scrollStepForProximity(fromTop, margin, maxStep);
        const next = Math.max(0, el.scrollTop - step);
        if (next !== el.scrollTop) {
          el.scrollTop = next;
          didScroll = true;
        }
      } else if (fromBottom > 0 && el.scrollTop < el.scrollHeight - el.clientHeight) {
        const step = scrollStepForProximity(fromBottom, margin, maxStep);
        const maxTop = el.scrollHeight - el.clientHeight;
        const next = Math.min(maxTop, el.scrollTop + step);
        if (next !== el.scrollTop) {
          el.scrollTop = next;
          didScroll = true;
        }
      }
    }
  }

  return didScroll;
}

function isNearScrollEdge(clientX: number, clientY: number): boolean {
  const margin = 72;
  if (
    clientX < margin ||
    clientX > window.innerWidth - margin ||
    clientY < margin ||
    clientY > window.innerHeight - margin
  ) {
    return true;
  }
  for (const el of collectScrollableAncestors()) {
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left + margin ||
      clientX > rect.right - margin ||
      clientY < rect.top + margin ||
      clientY > rect.bottom - margin
    ) {
      return true;
    }
  }
  return false;
}

export function useDragDrop({ onDrop, onDragStateChange }: UseDragDropOptions) {
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  // Refs for current values inside event handlers without causing re-renders
  const dragStateRef = useRef<DragState | null>(null);
  const pendingDragRef = useRef<{ assignmentId: number; startX: number; startY: number } | null>(null);
  const onDropRef = useRef(onDrop);
  const onDragStateChangeRef = useRef(onDragStateChange);
  const rafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const lastDropTargetRef = useRef<DropTarget | null>(null);
  const isListenersAttachedRef = useRef(false);

  useEffect(() => { onDropRef.current = onDrop; }, [onDrop]);
  useEffect(() => { onDragStateChangeRef.current = onDragStateChange; }, [onDragStateChange]);

  const stopAutoScroll = useCallback(() => {
    if (scrollRafRef.current) {
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, []);

  const refreshDropTargetAtPointer = useCallback(() => {
    if (!dragStateRef.current) return;
    const { x, y } = pointerPosRef.current;
    const zone = findDropZone(x, y, dragStateRef.current.assignmentId);
    const newTarget = zone ? { machineId: zone.machineId, beforeId: zone.beforeId } : null;
    const last = lastDropTargetRef.current;
    const changed =
      newTarget?.machineId !== last?.machineId || newTarget?.beforeId !== last?.beforeId;
    if (changed) {
      lastDropTargetRef.current = newTarget;
      setDropTarget(newTarget);
    }
  }, []);

  const tickAutoScroll = useCallback(() => {
    scrollRafRef.current = null;
    if (!dragStateRef.current) return;
    const { x, y } = pointerPosRef.current;
    const scrolled = autoScrollNearEdges(x, y);
    if (scrolled) refreshDropTargetAtPointer();
    if (dragStateRef.current && (scrolled || isNearScrollEdge(x, y))) {
      scrollRafRef.current = requestAnimationFrame(tickAutoScroll);
    }
  }, [refreshDropTargetAtPointer]);

  const ensureAutoScrollLoop = useCallback(() => {
    if (scrollRafRef.current != null) return;
    if (!dragStateRef.current) return;
    if (!isNearScrollEdge(pointerPosRef.current.x, pointerPosRef.current.y)) return;
    scrollRafRef.current = requestAnimationFrame(tickAutoScroll);
  }, [tickAutoScroll]);

  // Forward declarations for event listener functions stored in refs
  const onPointerMoveRef = useRef<((e: PointerEvent) => void) | null>(null);
  const onPointerUpRef = useRef<((e: PointerEvent) => void) | null>(null);
  const onPointerCancelRef = useRef<((e: PointerEvent) => void) | null>(null);
  const onKeyDownRef = useRef<((e: KeyboardEvent) => void) | null>(null);

  const detachWindowListeners = useCallback(() => {
    if (!isListenersAttachedRef.current) return;
    isListenersAttachedRef.current = false;
    if (onPointerMoveRef.current) window.removeEventListener("pointermove", onPointerMoveRef.current);
    if (onPointerUpRef.current) window.removeEventListener("pointerup", onPointerUpRef.current);
    if (onPointerCancelRef.current) window.removeEventListener("pointercancel", onPointerCancelRef.current);
    if (onKeyDownRef.current) window.removeEventListener("keydown", onKeyDownRef.current);
  }, []);

  const endDrag = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    stopAutoScroll();
    detachWindowListeners();
    pendingDragRef.current = null;
    dragStateRef.current = null;
    lastDropTargetRef.current = null;
    setDragState(null);
    setDropTarget(null);
    onDragStateChangeRef.current?.(false);
  }, [detachWindowListeners, stopAutoScroll]);

  const onPointerMove = useCallback((e: PointerEvent) => {
    pointerPosRef.current = { x: e.clientX, y: e.clientY };

    // If pending drag, check if pointer moved past threshold (4px)
    if (!dragStateRef.current && pendingDragRef.current) {
      const dist = Math.hypot(
        e.clientX - pendingDragRef.current.startX,
        e.clientY - pendingDragRef.current.startY
      );
      if (dist < 4) return;

      // Threshold exceeded — promote to active drag state
      const state: DragState = {
        assignmentId: pendingDragRef.current.assignmentId,
        ghostX: e.clientX,
        ghostY: e.clientY,
      };
      dragStateRef.current = state;
      setDragState(state);
      setDropTarget(null);
      lastDropTargetRef.current = null;
      onDragStateChangeRef.current?.(true);
    }

    if (!dragStateRef.current) return;

    autoScrollNearEdges(e.clientX, e.clientY);
    ensureAutoScrollLoop();

    // Update ghost position via RAF for smooth 60fps rendering
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!dragStateRef.current) return;
      const next: DragState = {
        ...dragStateRef.current,
        ghostX: e.clientX,
        ghostY: e.clientY,
      };
      dragStateRef.current = next;
      setDragState(next);

      // Find which drop zone we're over, excluding the dragged card
      const zone = findDropZone(e.clientX, e.clientY, dragStateRef.current.assignmentId);
      const newTarget = zone ? { machineId: zone.machineId, beforeId: zone.beforeId } : null;

      // Only update state if drop target actually changed
      const last = lastDropTargetRef.current;
      const changed =
        newTarget?.machineId !== last?.machineId ||
        newTarget?.beforeId !== last?.beforeId;

      if (changed) {
        lastDropTargetRef.current = newTarget;
        setDropTarget(newTarget);
      }
    });
  }, [ensureAutoScrollLoop]);

  const onPointerUp = useCallback((e: PointerEvent) => {
    if (dragStateRef.current) {
      const { assignmentId } = dragStateRef.current;
      const zone = findDropZone(e.clientX, e.clientY, assignmentId);

      // Prevent card click from opening modal immediately after drag
      const captureClick = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
        window.removeEventListener("click", captureClick, true);
      };
      window.addEventListener("click", captureClick, true);
      setTimeout(() => window.removeEventListener("click", captureClick, true), 120);

      endDrag();
      if (zone) {
        onDropRef.current(assignmentId, zone.machineId, zone.beforeId);
      }
    } else {
      // Did not move past drag threshold — was a clean click!
      endDrag();
    }
  }, [endDrag]);

  const onPointerCancel = useCallback((e: PointerEvent) => {
    if (e.buttons === 1) return;
    endDrag();
  }, [endDrag]);

  const onKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape") endDrag();
  }, [endDrag]);

  // Keep callback refs updated
  useEffect(() => {
    onPointerMoveRef.current = onPointerMove;
    onPointerUpRef.current = onPointerUp;
    onPointerCancelRef.current = onPointerCancel;
    onKeyDownRef.current = onKeyDown;
  }, [onPointerMove, onPointerUp, onPointerCancel, onKeyDown]);

  const attachWindowListeners = useCallback(() => {
    if (isListenersAttachedRef.current) return;
    isListenersAttachedRef.current = true;
    if (onPointerMoveRef.current) window.addEventListener("pointermove", onPointerMoveRef.current, { passive: true });
    if (onPointerUpRef.current) window.addEventListener("pointerup", onPointerUpRef.current);
    if (onPointerCancelRef.current) window.addEventListener("pointercancel", onPointerCancelRef.current);
    if (onKeyDownRef.current) window.addEventListener("keydown", onKeyDownRef.current);
  }, []);

  const beginDrag = useCallback((assignmentId: number, startX: number, startY: number) => {
    // Record pending drag start — only promote to actual drag after moving > 4px.
    // This allows clicking on cards to fire normal onClick events (to open modals).
    pendingDragRef.current = { assignmentId, startX, startY };
    pointerPosRef.current = { x: startX, y: startY };
    attachWindowListeners();
  }, [attachWindowListeners]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      detachWindowListeners();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopAutoScroll();
    };
  }, [detachWindowListeners, stopAutoScroll]);

  return {
    dragState,
    dropTarget,
    beginDrag,
    endDrag,
    isDragging: dragState !== null,
    draggingId: dragState?.assignmentId ?? null,
  };
}
