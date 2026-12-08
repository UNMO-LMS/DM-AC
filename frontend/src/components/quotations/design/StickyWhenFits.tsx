import React, { useEffect, useRef, useState } from "react";

/** Sticks to the top while scrolling, but only if the content fits on screen. */
export const StickyWhenFits: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setFits(el.offsetHeight + 32 <= window.innerHeight);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    window.addEventListener("resize", check);
    check();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", check);
    };
  }, []);

  return (
    <div ref={ref} className={`space-y-6 ${fits ? "lg:sticky lg:top-4" : ""}`}>
      {children}
    </div>
  );
};
