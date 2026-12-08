import React, { useContext, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { BorderBeam } from "@/components/ui/border-beam";
import { QuotationDesignContext } from "./designContext";

/** Shows the beam only while the user is working inside the parent card. */
export const FocusBeam: React.FC = () => {
  const enabled = useContext(QuotationDesignContext);
  const reduced = useReducedMotion();
  const marker = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const card = marker.current?.parentElement;
    if (!card) return;
    const onIn = () => setActive(true);
    const onOut = (e: FocusEvent) => {
      if (!card.contains(e.relatedTarget as Node | null)) setActive(false);
    };
    card.addEventListener("focusin", onIn);
    card.addEventListener("focusout", onOut);
    return () => {
      card.removeEventListener("focusin", onIn);
      card.removeEventListener("focusout", onOut);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <span ref={marker} hidden />
      {active && !reduced ? (
        // Light and very slow: change duration (seconds per lap) or the colour here
        <BorderBeam lightColor="rgba(160, 0, 0, 0.45)" lightWidth={260} duration={18} borderWidth={1.5} />
      ) : null}
    </>
  );
};
