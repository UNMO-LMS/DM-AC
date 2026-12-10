/** Trailing shipment index e.g. DN-SO-102590-1 → base + "-1", or INV79911-2 → base + "-2". */
export function splitShipmentDocumentSuffix(value: string): { base: string; suffix: string } {
  const full = String(value || "").trim();
  if (!full) return { base: "", suffix: "" };
  const m = full.match(/^(.*)(-\d+)$/);
  if (!m) return { base: full, suffix: "" };
  const suffix = m[2];
  const seq = Number(suffix.slice(1));
  if (!Number.isFinite(seq) || seq < 1 || seq > 9999) return { base: full, suffix: "" };
  return { base: m[1], suffix };
}

type Props = {
  value: string;
  className?: string;
  baseClassName?: string;
  suffixClassName?: string;
};

/** Document number with shipment suffix in brand red (DN / invoice / COC lists). */
export function ShipmentDocumentNumber({
  value,
  className = "",
  baseClassName = "text-[#1c1c1e]",
  suffixClassName = "text-[#A00000]",
}: Props) {
  const { base, suffix } = splitShipmentDocumentSuffix(value);
  if (!suffix) {
    return <span className={className || baseClassName}>{value}</span>;
  }
  return (
    <span className={className}>
      <span className={baseClassName}>{base}</span>
      <span className={suffixClassName}>{suffix}</span>
    </span>
  );
}
