import React from "react";
import { Boxes, Lock, PackageCheck, Truck } from "lucide-react";

type Props = {
  inventory?: {
    quantityOnHand?: number;
    quantityAvailable?: number;
    quantityReserved?: number;
    quantityIncoming?: number;
  } | null;
};

const STATS = [
  { key: "quantityOnHand", label: "Qty On Hand", hint: "Currently in stock", Icon: Boxes, tone: "bg-slate-100 text-slate-700", bar: "bg-slate-700" },
  { key: "quantityAvailable", label: "Qty Available", hint: "Free to use", Icon: PackageCheck, tone: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-600" },
  { key: "quantityReserved", label: "Qty Reserved", hint: "Held for jobs or orders", Icon: Lock, tone: "bg-red-50 text-[#A00000]", bar: "bg-[#A00000]" },
  { key: "quantityIncoming", label: "Incoming", hint: "Expected to arrive", Icon: Truck, tone: "bg-blue-50 text-blue-700", bar: "bg-blue-600" },
] as const;

export function InventoryStatCards({ inventory }: Props) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {STATS.map(({ key, label, hint, Icon, tone, bar }) => (
        <div key={key} className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${bar}`} />
          <dt className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[#475569]">{label}</span>
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
              <Icon className="size-5" aria-hidden />
            </span>
          </dt>
          <dd className="mt-3 text-4xl font-bold tracking-tight tabular-nums text-[#0F172A]">
            {Number(inventory?.[key] ?? 0).toLocaleString(undefined, { maximumFractionDigits: 4 })}
          </dd>
          <dd className="mt-1 text-xs text-[#64748B]">{hint}</dd>
        </div>
      ))}
    </dl>
  );
}
