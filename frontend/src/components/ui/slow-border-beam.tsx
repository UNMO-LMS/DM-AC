/** Card ke border par ghoomti halki roshni. Har seed ki speed, direction, lambai aur red shade alag. */
const SHADES = ["#A00000", "#BF0B1B", "#E11D48", "#7F1D1D", "#EF4444"];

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
@media (prefers-reduced-motion: reduce) { .slow-beam { animation: none !important; } }
`;

export function SlowBorderBeam({ seed }: { seed: number }) {
  const n = Math.abs(seed);
  const color = SHADES[n % SHADES.length];
  const duration = 18 + (n % 7) * 3;
  const arc = 70 + (n % 4) * 20;

  return (
    <>
      <style href="slow-border-beam" precedence="default">{CSS}</style>
      <span
        aria-hidden
        className="slow-beam pointer-events-none absolute -inset-px rounded-[inherit]"
        style={{
          background: `conic-gradient(from var(--beam-angle), transparent 0deg, ${color} ${arc / 2}deg, transparent ${arc}deg, transparent 360deg)`,
          animation: `slow-beam ${duration}s linear infinite ${n % 2 ? "reverse" : "normal"}`,
          animationDelay: `-${(n * 5.3) % duration}s`,
        }}
      />
    </>
  );
}