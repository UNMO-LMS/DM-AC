import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Search pill with rotating placeholders. Enter, Escape or the X makes the text vanish as particles. */
export const VanishSearch: React.FC<{ value: string; onChange: (v: string) => void; placeholders: string[] }> = ({ value, onChange, placeholders }) => {
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);

  useEffect(() => {
    if (calm()) return;
    const t = setInterval(() => setIndex((i) => i + 1), 3000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const vanish = () => {
    const el = input.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d", { willReadFrequently: true });
    onChange("");
    el?.focus();
    if (!el || !cv || !ctx || !value || calm()) return;
    cancelAnimationFrame(frame.current);
    const w = (cv.width = el.clientWidth);
    const h = (cv.height = el.clientHeight);
    const style = getComputedStyle(el);
    ctx.font = `${style.fontSize} ${style.fontFamily}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#a8101c";
    ctx.fillText(value, 0, h / 2);
    const data = ctx.getImageData(0, 0, w, h).data;
    let dots: { x: number; y: number; r: number }[] = [];
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) if (data[(y * w + x) * 4 + 3] > 90) dots.push({ x, y, r: 1.3 });
    let edge = Math.min(w, ctx.measureText(value).width);
    const step = () => {
      edge -= 5;
      ctx.clearRect(0, 0, w, h);
      dots = dots.filter((d) => d.r > 0);
      for (const d of dots) {
        if (d.x >= edge) {
          d.x += Math.random() * 2 - 0.6;
          d.y += Math.random() * 2 - 1;
          d.r -= 0.07 * Math.random();
        }
        if (d.r > 0) ctx.fillRect(d.x, d.y, d.r, d.r);
      }
      if (dots.length && edge > -150) frame.current = requestAnimationFrame(step);
      else ctx.clearRect(0, 0, w, h);
    };
    step();
  };

  const text = placeholders[index % placeholders.length];
  return (
    <div className="tc-search">
      <Search className="w-[13px] h-[13px] shrink-0" />
      <div className="relative flex-1 min-w-0 h-full">
        <input
          ref={input}
          value={value}
          onChange={(e) => {
            cancelAnimationFrame(frame.current);
            canvas.current?.getContext("2d")?.clearRect(0, 0, canvas.current.width, canvas.current.height);
            onChange(e.target.value);
          }}
          onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && vanish()}
          aria-label="Search conversations"
        />
        <canvas ref={canvas} aria-hidden="true" />
        {!value && (
          <span key={text} className="tc-search-hint" aria-hidden="true">
            {text}
          </span>
        )}
      </div>
      {value && (
        <button type="button" onClick={vanish} aria-label="Clear search">
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};
