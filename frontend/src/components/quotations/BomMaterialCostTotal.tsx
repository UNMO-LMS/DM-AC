import { useRef } from "react";
import {
  PoundSterlingIcon,
  type PoundSterlingIconHandle,
} from "@/components/ui/animated-icons/PoundSterlingIcon";

/** "Total Material Cost" in the BOM footer bar, with an animated pound icon (hover plays it). */
export function BomMaterialCostTotal({ value }: { value: string }) {
  const iconRef = useRef<PoundSterlingIconHandle>(null);

  return (
    <p
      className="q-bom-routing-overlay__bom-material-total q-bom-routing-overlay__bom-material-total--icon"
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
    >
      <PoundSterlingIcon ref={iconRef} size={16} className="q-bom-routing-overlay__bom-material-icon" aria-hidden />
      <span className="q-bom-routing-overlay__bom-material-label">Total Material Cost</span>
      <span className="q-bom-routing-overlay__bom-material-value">{value}</span>
    </p>
  );
}

export default BomMaterialCostTotal;