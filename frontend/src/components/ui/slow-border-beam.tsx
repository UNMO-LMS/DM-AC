/** Card par bohat dheemi roshni. Rang operation ke NAAM se tay hota hai: same operation = same rang. */
const CSS = `
@property --beam-angle { syntax: "<angle>"; initial-value: 0deg; inherits: false; }
@keyframes slow-beam { to { --beam-angle: 360deg; } }
.slow-beam {
  padding: 2px;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
}
.slow-glow {
  opacity: 0.22;
  -webkit-mask: linear-gradient(#000, transparent var(--glow-edge), transparent calc(100% - var(--glow-edge)), #000), linear-gradient(to right, #000, transparent var(--glow-edge), transparent calc(100% - var(--glow-edge)), #000);
  mask: linear-gradient(#000, transparent var(--glow-edge), transparent calc(100% - var(--glow-edge)), #000), linear-gradient(to right, #000, transparent var(--glow-edge), transparent calc(100% - var(--glow-edge)), #000);
}
@media (prefers-reduced-motion: reduce) { .slow-beam, .slow-glow { animation: none !important; } }
`;

function hashName(name: string) {
  let h = 2166136261;
  for (const ch of name.trim().toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function SlowBorderBeam({ name, compact = false }: { name: string; compact?: boolean }) {
  const n = hashName(name);
  const hue = (n % 24) * 15;
  const beams = 1 + ((n >>> 5) % 3);
  const step = 360 / beams;
  const duration = 40 + ((n >>> 8) % 7) * 6; // ek chakkar 40 se 76 second

  const gradient = (arc: number) => {
    const stops = Array.from({ length: beams }, (_, i) => {
      const start = i * step;
      return `transparent ${start}deg, hsl(${hue} 75% 45%) ${start + arc * 0.4}deg, hsl(${hue} 80% 58%) ${start + arc * 0.7}deg, transparent ${start + arc}deg`;
    });
    return `conic-gradient(from var(--beam-angle), ${stops.join(", ")}, transparent 360deg)`;
  };

  const motion = {
    animation: `slow-beam ${duration}s linear infinite ${(n >>> 11) % 2 ? "reverse" : "normal"}`,
    animationDelay: `-${(n >>> 13) % duration}s`,
  };
  const arc = Math.min(90, step * 0.6);

  return (
    <>
      <style href="slow-border-beam-v4" precedence="default">{CSS}</style>
      <span
        aria-hidden
        className="slow-glow pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ ...motion, background: gradient(Math.min(arc * 1.5, step)), ["--glow-edge" as string]: compact ? "28px" : "56px" }}
      />
    </>
  );
}
