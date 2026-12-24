import { Check as C, ChevronLeft, ChevronRight, ChevronsDown, Pin, Plus as P, Trash2, X as Close, type LucideIcon, type LucideProps } from "lucide-react";

const icon = (I: LucideIcon) =>
  function Icon({ weight, ...props }: LucideProps & { weight?: "bold" | "fill" }) {
    return <I size="1em" strokeWidth={weight === "bold" ? 3 : 2} fill={weight === "fill" ? "currentColor" : "none"} {...props} />;
  };

export const CaretDoubleDown = icon(ChevronsDown);
export const CaretLeft = icon(ChevronLeft);
export const CaretRight = icon(ChevronRight);
export const Check = icon(C);
export const Plus = icon(P);
export const PushPin = icon(Pin);
export const Trash = icon(Trash2);
export const X = icon(Close);