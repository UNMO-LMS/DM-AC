import { useEffect, useRef, useState } from "react";

export function CountUpValue({
  target,
  prefix = "£",
  duration = 900,
  decimals = 2,
}: {
  target: number;
  prefix?: string;
  duration?: number;
  decimals?: number;
}) {
  const [value, setValue] = useState(0);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    let raf = 0;
    startTimeRef.current = null;
    const step = (ts: number) => {
      if (startTimeRef.current === null) startTimeRef.current = ts;
      const p = Math.min((ts - startTimeRef.current) / duration, 1);
      setValue(target * p);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  // Prefer -£1,234.56 over £-1234.56 for negatives
  const safe = Math.abs(value) < 0.0001 ? 0 : value;
  const abs = Math.abs(safe).toFixed(decimals);
  const sign = safe < 0 ? "-" : "";
  return (
    <span>
      {sign}
      {prefix}
      {abs}
    </span>
  );
}

