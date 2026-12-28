// Lets the canvas move while the pointer is over a form (Edit mode).
// Wheel: pans (Shift = sideways, Ctrl = zoom). Middle-drag or Space + drag: pans.
const TYPING = "input, textarea, select, button, [contenteditable='true']";

function innerCanScroll(target: Element | null, dx: number, dy: number): boolean {
  const view = target?.ownerDocument.defaultView;
  for (let el = target; el && view; el = el.parentElement) {
    const style = view.getComputedStyle(el);
    const scrollsY = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const scrollsX = /(auto|scroll)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if (Math.abs(dy) >= Math.abs(dx)) {
      if (scrollsY && (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return true;
    } else if (scrollsX && (dx < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1)) {
      return true;
    }
  }
  return false;
}

export function attachFrameBridge(iframe: HTMLIFrameElement, stage: HTMLElement): () => void {
  const doc = iframe.contentDocument;
  if (!doc) return () => {};

  // A point inside the form, expressed in the canvas page's coordinates.
  const outer = (event: MouseEvent) => {
    const box = iframe.getBoundingClientRect();
    const scale = box.width / (iframe.offsetWidth || box.width);
    return { x: box.left + event.clientX * scale, y: box.top + event.clientY * scale };
  };

  const onWheel = (event: WheelEvent) => {
    const zoom = event.ctrlKey || event.metaKey;
    if (!zoom && innerCanScroll(event.target as Element, event.deltaX, event.deltaY)) return;
    event.preventDefault();
    const point = outer(event);
    stage.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        clientX: point.x,
        clientY: point.y,
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      })
    );
  };

  let space = false;
  let last: { x: number; y: number } | null = null;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== "Space" || (event.target as Element).closest?.(TYPING)) return;
    event.preventDefault();
    space = true;
    doc.documentElement.style.cursor = "grab";
  };
  const release = () => {
    space = false;
    last = null;
    doc.documentElement.style.cursor = "";
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.code === "Space") release();
  };
  const onDown = (event: MouseEvent) => {
    if (event.button !== 1 && !(event.button === 0 && space)) return;
    event.preventDefault();
    event.stopPropagation();
    last = outer(event);
  };
  const onMove = (event: MouseEvent) => {
    if (!last) return;
    if (!event.buttons) {
      last = null;
      return;
    }
    const next = outer(event);
    stage.dispatchEvent(new CustomEvent("xc-pan", { detail: { x: next.x - last.x, y: next.y - last.y } }));
    last = next;
  };
  const onUp = () => {
    last = null;
  };

  const view = iframe.contentWindow;
  doc.addEventListener("wheel", onWheel, { passive: false, capture: true });
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("keyup", onKeyUp, true);
  doc.addEventListener("mousedown", onDown, true);
  doc.addEventListener("mousemove", onMove, true);
  doc.addEventListener("mouseup", onUp, true);
  view?.addEventListener("blur", release);
  return () => {
    doc.removeEventListener("wheel", onWheel, true);
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("keyup", onKeyUp, true);
    doc.removeEventListener("mousedown", onDown, true);
    doc.removeEventListener("mousemove", onMove, true);
    doc.removeEventListener("mouseup", onUp, true);
    view?.removeEventListener("blur", release);
  };
}
