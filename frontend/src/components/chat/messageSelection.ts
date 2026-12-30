import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type React from "react";

const HOLD_MS = 850;
let selected: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function selectMessage(id: string | null) {
  selected = id;
  listeners.forEach((l) => l());
}
export const useSelectedId = () => useSyncExternalStore(subscribe, () => selected);

/** Hold a message row for 0.85s to select it. While one is selected, a tap moves or clears it. */
export function useLongPressSelect(id: string, enabled: boolean) {
  const current = useSelectedId();
  const [pressing, setPressing] = useState(false);
  const timer = useRef(0);
  const start = useRef({ x: 0, y: 0 });
  const held = useRef(false);

  const cancel = () => {
    window.clearTimeout(timer.current);
    setPressing(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onControl = (e: React.SyntheticEvent) =>
    !!(e.target as HTMLElement).closest("button, a, input, textarea, audio, [role='slider']");

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      held.current = false;
      if (!enabled || e.button !== 0 || onControl(e)) return;
      start.current = { x: e.clientX, y: e.clientY };
      setPressing(true);
      timer.current = window.setTimeout(() => {
        held.current = true;
        setPressing(false);
        selectMessage(id);
        navigator.vibrate?.(20);
      }, HOLD_MS);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) cancel();
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => {
      if (pressing || held.current) e.preventDefault();
    },
    onClick: (e: React.MouseEvent) => {
      if (held.current) {
        held.current = false;
        return;
      }
      if (current && enabled && !onControl(e)) selectMessage(current === id ? null : id);
    },
  };

  const state = current === id ? "tc-selected" : pressing ? "tc-pressing" : "";
  return { handlers, state };
}
