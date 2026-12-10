import { useRef } from "react";
import { BoxesIcon, type BoxesIconHandle } from "@/components/ui/animated-icons/BoxesIcon";
import { UnderlineLink } from "@/components/ui/underline-link";

interface AssemblyCodeThumbProps {
  code: string;
  href?: string;
}

/** Thumb box in the BOM & Routing header: animated Boxes icon on top, item code (underline link) below. */
export function AssemblyCodeThumb({ code, href }: AssemblyCodeThumbProps) {
  const iconRef = useRef<BoxesIconHandle>(null);

  return (
    <div
      className="q-bom-routing-overlay__assembly-thumb q-bom-routing-overlay__assembly-thumb--icon"
      data-testid="bom-routing-assembly-thumb"
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
    >
      <BoxesIcon ref={iconRef} size={20} className="text-[#991b1b]" aria-hidden />
      {href ? (
        <UnderlineLink
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open ${code}`}
          className="leading-none text-[#64748b] hover:text-[#991b1b] focus-visible:outline-none"
        >
          {code}
        </UnderlineLink>
      ) : (
        <span className="leading-none">{code}</span>
      )}
    </div>
  );
}

export default AssemblyCodeThumb;