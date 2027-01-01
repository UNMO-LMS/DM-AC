import React from "react";
import { ArrowRight, PackageCheck } from "lucide-react";

type Props = {
  orderedUnits: number;
  acceptedUnits: number;
  rejectedUnits: number;
  receiptCount: number;
  onViewReceipts: () => void;
};

const qty = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 2 });

/** Shown on a fully received purchase order, which is view-only. */
export const PurchaseOrderLockedBanner: React.FC<Props> = ({
  orderedUnits,
  acceptedUnits,
  rejectedUnits,
  receiptCount,
  onViewReceipts,
}) => {
  const facts = [
    { label: "Accepted", value: `${qty(acceptedUnits)} of ${qty(orderedUnits)}` },
    { label: "Rejected", value: qty(rejectedUnits) },
    { label: "Goods receipts", value: qty(receiptCount) },
  ];

  return (
    <section
      aria-label="Purchase order is locked"
      className="mb-4 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-emerald-200 border-l-4 border-l-emerald-600 bg-white px-4 py-3 shadow-sm"
    >
      <div className="flex min-w-[16rem] flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
          <PackageCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="m-0 text-sm font-semibold text-gray-900">Order fully received</p>
          <p className="m-0 mt-0.5 text-xs text-gray-600">
            Editing is locked so this order stays matched to its goods receipts.
          </p>
        </div>
      </div>

      <dl className="m-0 flex flex-wrap gap-x-6 gap-y-2">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-[11px] text-gray-500">{fact.label}</dt>
            <dd className="m-0 text-sm font-semibold tabular-nums text-gray-900">{fact.value}</dd>
          </div>
        ))}
      </dl>

      <button
        type="button"
        onClick={onViewReceipts}
        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        View goods receipts
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </section>
  );
};
