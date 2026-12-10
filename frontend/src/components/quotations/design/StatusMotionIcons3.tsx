import { useEffect, useRef } from "react";
import { BanIcon, type BanIconHandle } from "../../ui/animated-icons/BanIcon";
import { PartyPopperIcon, type PartyPopperIconHandle } from "../../ui/animated-icons/PartyPopperIcon";

/* Play on mount; StatusIcon remounts them on dropdown open and hover. */
export function RejectedBanIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const ref = useRef<BanIconHandle>(null);
  useEffect(() => {
    ref.current?.startAnimation();
  }, []);
  return <BanIcon ref={ref} size={size} className="q-st__motion w-full h-full" />;
}

export function WonPartyIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const ref = useRef<PartyPopperIconHandle>(null);
  useEffect(() => {
    ref.current?.startAnimation();
  }, []);
  return <PartyPopperIcon ref={ref} size={size} className="q-st__motion w-full h-full" />;
}