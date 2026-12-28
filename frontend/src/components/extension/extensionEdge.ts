// Edge geometry, ported from the PanelUI Flow component (smoothstep + arrow).
export type Side = "top" | "right" | "bottom" | "left";
export type Rect = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

const NORMAL: Record<Side, Point> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};

function anchorOf(rect: Rect, side: Side): Point {
  if (side === "top") return { x: rect.x + rect.width / 2, y: rect.y };
  if (side === "bottom") return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
  if (side === "left") return { x: rect.x, y: rect.y + rect.height / 2 };
  return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
}

// Whichever axis the cards are further apart on decides which faces connect.
function autoSides(a: Rect, b: Rect): [Side, Side] {
  const dx = b.x + b.width / 2 - (a.x + a.width / 2);
  const dy = b.y + b.height / 2 - (a.y + a.height / 2);
  if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? ["right", "left"] : ["left", "right"];
  return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
}

function bend(a: Point, b: Point, c: Point, radius: number): string {
  const size = Math.min(Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2, radius);
  if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) return `L${b.x},${b.y}`;
  if (a.y === b.y) {
    const xDir = a.x < c.x ? -1 : 1;
    const yDir = a.y < c.y ? 1 : -1;
    return `L${b.x + size * xDir},${b.y}Q${b.x},${b.y} ${b.x},${b.y + size * yDir}`;
  }
  const xDir = a.x < c.x ? 1 : -1;
  const yDir = a.y < c.y ? -1 : 1;
  return `L${b.x},${b.y + size * yDir}Q${b.x},${b.y} ${b.x + size * xDir},${b.y}`;
}

export function linkBetween(a: Rect, b: Rect) {
  const [fromSide, toSide] = autoSides(a, b);
  const from = anchorOf(a, fromSide);
  const tip = anchorOf(b, toSide);
  const out = NORMAL[fromSide];
  const into = NORMAL[toSide];
  const head = 18;
  const gap = 40;
  const end = { x: tip.x + into.x * head * 0.6, y: tip.y + into.y * head * 0.6 };
  const start = { x: from.x + out.x * gap, y: from.y + out.y * gap };
  const stop = { x: tip.x + into.x * gap, y: tip.y + into.y * gap };
  const middle: Point[] =
    out.x !== 0
      ? [{ x: (start.x + stop.x) / 2, y: start.y }, { x: (start.x + stop.x) / 2, y: stop.y }]
      : [{ x: start.x, y: (start.y + stop.y) / 2 }, { x: stop.x, y: (start.y + stop.y) / 2 }];
  const route = [from, start, ...middle, stop, end].filter(
    (p, i, all) => i === 0 || p.x !== all[i - 1].x || p.y !== all[i - 1].y
  );
  let path = `M${route[0].x},${route[0].y}`;
  for (let i = 1; i < route.length - 1; i += 1) path += bend(route[i - 1], route[i], route[i + 1], 16);
  path += `L${route[route.length - 1].x},${route[route.length - 1].y}`;

  // Arrowhead pointing into the target face.
  const base = { x: tip.x + into.x * head, y: tip.y + into.y * head };
  const half = head * 0.45;
  const arrow = `M${tip.x},${tip.y} L${base.x - into.y * half},${base.y + into.x * half} L${base.x + into.y * half},${base.y - into.x * half} Z`;

  return { path, arrow, from, label: { x: (start.x + stop.x) / 2, y: (start.y + stop.y) / 2 } };
}
