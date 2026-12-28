import "./coin3d.css";

type Props = { icon: React.ElementType; color: string };

/** CSS 3D coin: chrome kinara, rangeen face. Hover par saamne ghoom kar upar uthta hai */
export function Coin3D({ icon: Icon, color }: Props) {
  return (
    <span className="coin3d" aria-hidden="true">
      <span className="coin3d-body">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="coin3d-rim" style={{ transform: `translateZ(${i - 7}px)` }} />
        ))}
        <span className="coin3d-face" style={{ backgroundColor: color }}>
          <Icon size={22} strokeWidth={2.2} />
        </span>
      </span>
    </span>
  );
}