import { Boxes, Lock, PackageCheck, Truck } from "lucide-react";
import { ServiceCard } from "./service-card";

type Props = {
  inventory?: {
    quantityOnHand?: number;
    quantityAvailable?: number;
    quantityReserved?: number;
    quantityIncoming?: number;
  } | null;
};

const STATS = [
  { key: "quantityOnHand", title: "Qty On Hand", hint: "Currently in stock", Icon: Boxes, variant: "gray", art: "text-slate-500/30" },
  { key: "quantityAvailable", title: "Qty Available", hint: "Free to use", Icon: PackageCheck, variant: "default", art: "text-emerald-600/25" },
  { key: "quantityReserved", title: "Qty Reserved", hint: "Held for jobs or orders", Icon: Lock, variant: "red", art: "text-white/25" },
  { key: "quantityIncoming", title: "Incoming", hint: "Expected to arrive", Icon: Truck, variant: "blue", art: "text-white/25" },
] as const;

export function InventoryStatCards({ inventory }: Props) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      {STATS.map(({ key, title, hint, Icon, variant, art }) => (
        <ServiceCard
          key={key}
          title={title}
          variant={variant}
          className="min-h-[180px]"
          art={<Icon className={`h-40 w-40 ${art}`} strokeWidth={1.25} />}
        >
          <p className="mt-4 text-5xl font-bold tracking-tight tabular-nums">
            {Number(inventory?.[key] ?? 0).toLocaleString(undefined, { maximumFractionDigits: 4 })}
          </p>
          <p className="mt-2 text-sm opacity-80">{hint}</p>
        </ServiceCard>
      ))}
    </div>
  );
}