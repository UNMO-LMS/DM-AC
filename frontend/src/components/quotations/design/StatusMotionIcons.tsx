import { useEffect, useRef } from "react";
import { ClockAlertIcon, type ClockAlertIconHandle } from "../../ui/animated-icons/ClockAlertIcon";
import { SendIcon, type SendIconHandle } from "../../ui/animated-icons/SendIcon";

/* Play on mount; StatusIcon remounts them on dropdown open and hover. */
export function PendingClockIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const ref = useRef<ClockAlertIconHandle>(null);
  useEffect(() => {
    ref.current?.startAnimation();
  }, []);
  return <ClockAlertIcon ref={ref} size={size} className="q-st__motion w-full h-full" />;
}

export function SentSendIcon({ size = 20 }: { size?: number; strokeWidth?: number }) {
  const ref = useRef<SendIconHandle>(null);
  useEffect(() => {
    ref.current?.startAnimation();
    // the send variant ends displaced, so bring the plane back
    const t = window.setTimeout(() => ref.current?.stopAnimation(), 900);
    return () => window.clearTimeout(t);
  }, []);
  return <SendIcon ref={ref} size={size} className="q-st__motion w-full h-full" />;
}