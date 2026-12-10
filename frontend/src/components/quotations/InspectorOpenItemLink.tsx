import { useRef } from "react";
import {
  SquareArrowOutUpRightIcon,
  type SquareArrowOutUpRightIconHandle,
} from "../ui/animated-icons/SquareArrowOutUpRightIcon";

/** Panel header open-item link, same animated icon as "Open full item". */
export function InspectorOpenItemLink({ href }: { href: string }) {
  const iconRef = useRef<SquareArrowOutUpRightIconHandle>(null);
  const play = () => iconRef.current?.startAnimation();
  const stop = () => iconRef.current?.stopAnimation();

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="q-item-inspector__header-link"
      title="Open catalog item"
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
    >
      <SquareArrowOutUpRightIcon ref={iconRef} size={14} aria-hidden />
    </a>
  );
}