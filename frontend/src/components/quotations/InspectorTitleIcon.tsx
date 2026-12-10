import { useEffect, useRef } from "react";
import { BoxIcon, type BoxIconHandle } from "../ui/animated-icons/BoxIcon";

/** Box icon left of the item name: plays once when a line is opened, replays on hover. */
export function InspectorTitleIcon() {
  const iconRef = useRef<BoxIconHandle>(null);

  useEffect(() => {
    iconRef.current?.startAnimation();
  }, []);

  return (
    <span
      className="inline-flex shrink-0 text-[#a00000]"
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
    >
      <BoxIcon ref={iconRef} size={20} aria-hidden />
    </span>
  );
}