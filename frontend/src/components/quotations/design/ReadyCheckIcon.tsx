import { useEffect, useRef } from "react";
import { CheckCheckIcon, type CheckCheckIconHandle } from "../../ui/animated-icons/CheckCheckIcon";

/** Plays on mount; StatusIcon remounts it on dropdown open and hover, so it replays then. */
export function ReadyCheckIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const iconRef = useRef<CheckCheckIconHandle>(null);

  useEffect(() => {
    iconRef.current?.startAnimation();
  }, []);

  return <CheckCheckIcon ref={iconRef} size={size} className="q-st__motion w-full h-full" />;
}