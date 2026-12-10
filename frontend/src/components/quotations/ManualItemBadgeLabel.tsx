import { useEffect, useRef } from "react";
import { FilePenLineIcon, type FilePenLineIconHandle } from "../ui/animated-icons/FilePenLineIcon";

/** "Manual Item" label with icon: plays once when a line is opened, replays on hover. */
export function ManualItemBadgeLabel() {
  const iconRef = useRef<FilePenLineIconHandle>(null);

  useEffect(() => {
    iconRef.current?.startAnimation();
  }, []);

  return (
    <span
      className="inline-flex items-center gap-1 align-middle"
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
    >
      <FilePenLineIcon ref={iconRef} size={12} className="inline-flex shrink-0" aria-hidden />
      Manual Item
    </span>
  );
}