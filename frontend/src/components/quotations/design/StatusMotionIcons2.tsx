import { useEffect, useRef } from "react";
import { ListChecksIcon, type ListChecksIconHandle } from "../../ui/animated-icons/ListChecksIcon";
import { StampIcon, type StampIconHandle } from "../../ui/animated-icons/StampIcon";

/* Play on mount; StatusIcon remounts them on dropdown open and hover. */
export function CompletedListIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const ref = useRef<ListChecksIconHandle>(null);
  useEffect(() => {
    ref.current?.startAnimation();
  }, []);
  return <ListChecksIcon ref={ref} size={size} className="q-st__motion w-full h-full" />;
}

export function ApprovedStampIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const ref = useRef<StampIconHandle>(null);
  useEffect(() => {
    ref.current?.startAnimation();
  }, []);
  return <StampIcon ref={ref} size={size} className="q-st__motion w-full h-full" />;
}