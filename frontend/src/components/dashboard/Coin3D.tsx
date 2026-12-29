import { useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createCoinPainter, type CoinPainter } from "./coinScene";
import "./coin3d.css";

type Props = { icon: React.ElementType; color: string };

/** Coin Rack Selector wala 3D coin: chrome rim, glossy face, slot block. Card hover par coin slot se uthta hai */
export function Coin3D({ icon: Icon, color }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const svg = renderToStaticMarkup(<Icon color="#ffffff" size={256} strokeWidth={2.2} />);
    let painter: CoinPainter;
    try {
      painter = createCoinPainter(canvas, color, svg);
    } catch {
      setFailed(true);
      return;
    }
    const card = canvas.closest("a");
    const up = () => painter.setRaised(true);
    const down = () => painter.setRaised(false);
    card?.addEventListener("pointerenter", up);
    card?.addEventListener("pointerleave", down);
    card?.addEventListener("focus", up);
    card?.addEventListener("blur", down);
    return () => {
      card?.removeEventListener("pointerenter", up);
      card?.removeEventListener("pointerleave", down);
      card?.removeEventListener("focus", up);
      card?.removeEventListener("blur", down);
      painter.dispose();
    };
  }, [Icon, color]);

  if (failed) {
    return (
      <span className="coin3d coin3d-flat" style={{ backgroundColor: color }} aria-hidden="true">
        <Icon size={26} />
      </span>
    );
  }
  return <canvas ref={ref} className="coin3d" aria-hidden="true" />;
}
