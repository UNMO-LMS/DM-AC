import { useEffect, useId, useRef } from "react";
import "./PeakSparkline.css";

const W = 240;
const H = 44;
const DRAW_MS = 2100;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Props {
  data: Array<number | { value: number }>;
  color: string;
  delay?: number;
}

/** Line baayen se draw hoti hai, dot saath chalta hai aur sab se unchi jagah par ruk kar pulse karta hai. */
export function PeakSparkline({ data, color, delay = 0 }: Props) {
  const id = useId().replace(/:/g, "");
  const clipRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);

  const values = data.map((d) => (typeof d === "number" ? d : Number(d?.value ?? 0)));
  const safe = values.length >= 2 ? values : [0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const points = safe.map((v, i) => ({
    x: (i / (safe.length - 1)) * W,
    y: 8 + (1 - (max === min ? 0.15 : (v - min) / (max - min))) * (H - 14),
  }));
  const peak = max === min ? safe.length - 1 : safe.indexOf(max);
  const line = points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const signature = safe.join(",");

  useEffect(() => {
    const clip = clipRef.current;
    const dot = dotRef.current;
    if (!clip || !dot) return;
    const yAt = (x: number) => {
      const step = W / (points.length - 1);
      const i = Math.min(points.length - 2, Math.floor(x / step));
      const f = (x - points[i].x) / step;
      return points[i].y + (points[i + 1].y - points[i].y) * f;
    };
    const place = (progress: number) => {
      const x = Math.min(progress * W, points[peak].x);
      clip.style.clipPath = `inset(-8px ${(100 - progress * 100).toFixed(2)}% 0 0)`;
      dot.style.left = `clamp(6px, ${((x / W) * 100).toFixed(2)}%, calc(100% - 6px))`;
      dot.style.top = `${yAt(x).toFixed(2)}px`;
      dot.style.opacity = progress > 0 ? "1" : "0";
      dot.classList.toggle("peak-dot-landed", progress * W >= points[peak].x && progress > 0);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      place(1);
      return;
    }
    place(0);
    let frame = 0;
    const start = performance.now() + 250 + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / DRAW_MS));
      place(ease(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Sirf data badalne par dobara chale, har render par nahi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, delay]);

  return (
    <div className="relative w-full h-[44px] mt-auto pointer-events-none select-none" aria-hidden>
      <div ref={clipRef} className="absolute inset-0">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full block overflow-visible">
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.24" />
              <stop offset="100%" stopColor={color} stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={`${id}-line`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="0">
              <stop offset="0" stopColor={color} stopOpacity="0.35" />
              <stop offset={points[peak].x / W} stopColor={color} stopOpacity="1" />
              <stop offset="1" stopColor={color} stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${id}-fill)`} />
          <path d={line} fill="none" stroke={`url(#${id}-line)`} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <span ref={dotRef} className="peak-dot" style={{ color, opacity: 0 }} />
    </div>
  );
}