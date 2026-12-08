import type { SalesOrderJobCreationGate } from "../../lib/salesOrderContractReview";

type Props = {
  gate?: SalesOrderJobCreationGate | null;
  className?: string;
};

/** Shown on shipment sidebars when a line is selected and contract review blocks production/shipping. */
export function SalesOrderSelectedLineCrBanner({ gate, className = "mb-3" }: Props) {
  if (!gate?.state) return null;

  if (gate.state === "rejected") {
    return (
      <div
        className={`rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-900 leading-relaxed ${className}`}
      >
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-white text-red-800 border border-red-200">
            Contract review rejected
          </span>
        </div>
        <p className="m-0">
          This line was rejected on contract review. Jobs, dispatch, and invoices are not available for this
          item.
        </p>
        {gate.reason ? <p className="m-0 mt-1 text-[11px] text-red-800/90">{gate.reason}</p> : null}
      </div>
    );
  }

  if (gate.state === "pending") {
    return (
      <div
        className={`rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-950 leading-relaxed ${className}`}
      >
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-white text-amber-900 border border-amber-200">
            Contract review pending
          </span>
        </div>
        <p className="m-0">
          This line is waiting for contract review approval before dispatch and invoicing can proceed.
        </p>
        {gate.reason ? <p className="m-0 mt-1 text-[11px] text-amber-900/90">{gate.reason}</p> : null}
      </div>
    );
  }

  return null;
}

export function selectedLineCrBlocksShipment(gate?: SalesOrderJobCreationGate | null): boolean {
  if (!gate) return false;
  return !gate.allowed || gate.state === "rejected" || gate.state === "pending";
}
