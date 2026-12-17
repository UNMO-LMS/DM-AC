import React, { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

export const ScrollTopButton: React.FC = () => {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const scroller = anchorRef.current?.parentElement;
    if (!scroller) return;
    const onScroll = () => setVisible(scroller.scrollTop > 400);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <span ref={anchorRef} className="hidden" />
      {visible && (
        <button
          type="button"
          aria-label="Back to top"
          onClick={() => anchorRef.current?.parentElement?.scrollTo({ top: 0, behavior: "smooth" })}
          className="ui-fade-up fixed bottom-28 right-6 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-[#A30D19] shadow-lg hover:bg-[#FEF2F2]"
        >
          <ArrowUp className="h-4 w-4" aria-hidden />
        </button>
      )}
    </>
  );
};
