import { useRef } from "react";
import { XIcon, type XIconHandle } from "../ui/animated-icons/XIcon";

export function InspectorCloseButton({ onClick }: { onClick: () => void }) {
  const iconRef = useRef<XIconHandle>(null);
  const play = () => iconRef.current?.startAnimation();
  const stop = () => iconRef.current?.stopAnimation();

  return (
    <button
      type="button"
      onClick={onClick}
      className="q-item-inspector__close"
      aria-label="Close"
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
    >
      <XIcon ref={iconRef} size={16} className="inline-flex" aria-hidden />
    </button>
  );
}