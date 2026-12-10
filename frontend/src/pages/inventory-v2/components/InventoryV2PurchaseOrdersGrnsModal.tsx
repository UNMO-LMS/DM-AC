import React, { useEffect } from "react";
import { ChevronRight, X } from "lucide-react";
import grnSectionIcon from "../../../assets/inventory/documentandfiles.svg";
import poSectionIcon from "../../../assets/inventory/purchase-orders-icon.svg";

const poppins = "font-[Poppins,Inter,sans-serif]";

export type InventoryV2GrnLink = {
  grnId: number;
  grnNumber: string;
  poNumber: string;
  status: string;
  acceptedQty: number;
};

export type InventoryV2PoLink = {
  poId: number;
  poNumber: string;
  status: string;
  qty: number;
};

type Props = {
  open: boolean;
  onClose: () => void;
  itemLabel: string;
  grnLinks: InventoryV2GrnLink[];
  poLinks: InventoryV2PoLink[];
  onGrnClick: (grnId: number) => void;
  onPoClick: (poId: number) => void;
};

function statusTone(status: string): string {
  const s = String(status || "").toLowerCase();
  if (s.includes("received")) return "text-[#C57B06]";
  if (s.includes("open") || s.includes("pending")) return "text-[#0E57A4]";
  return "text-[#27AE60]";
}

function SectionHeader({
  iconSrc,
  title,
  description,
  count,
}: {
  iconSrc: string;
  title: string;
  description: string;
  count: number;
}) {
  return (
    <div className={`flex items-start gap-3 ${poppins}`}>
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FAE5E7]"
        aria-hidden
      >
        <img src={iconSrc} alt="" className="h-5 w-5 object-contain" />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="text-[15px] font-semibold leading-tight text-black">{title}</h3>
        <p className="mt-1 text-[12px] font-medium leading-snug text-[#8B8B8B]">{description}</p>
      </div>
      <div
        className="flex h-8 min-w-[32px] shrink-0 items-center justify-center rounded-[13px] bg-[#EFEFEF] px-2 text-[14px] font-semibold leading-none text-[#6F6E75]"
      >
        {count}
      </div>
    </div>
  );
}

function LinkCard({
  iconSrc,
  title,
  subtitle,
  status,
  onClick,
}: {
  iconSrc: string;
  title: string;
  subtitle: string;
  status: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[14px] border border-[#DEDEDE] bg-white px-3.5 py-2.5 text-left transition-colors hover:bg-[#FFF6F6] hover:border-[#A00000] ${poppins}`}
    >
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FAE5E7]"
        aria-hidden
      >
        <img src={iconSrc} alt="" className="h-4 w-4 object-contain" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold leading-tight text-[#A00000] truncate">{title}</div>
        <div className="mt-0.5 text-[13px] font-medium leading-snug text-[#8B8B8B]">
          {subtitle}
          <span className={statusTone(status)}> {status}</span>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#B0B0B0]" strokeWidth={2} />
    </button>
  );
}

export const InventoryV2PurchaseOrdersGrnsModal: React.FC<Props> = ({
  open,
  onClose,
  itemLabel,
  grnLinks,
  poLinks,
  onGrnClick,
  onPoClick,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-black/20 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inv2-po-grn-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-[min(100%,calc(100vw-1.5rem))] max-w-[600px] overflow-hidden rounded-[14px] bg-white shadow-lg ring-1 ring-black/5 ${poppins}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="relative rounded-t-[14px] bg-[#A00000] px-5 py-4 shadow-[inset_0_4px_11px_4px_#0000001F]"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg p-1 text-white/90 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
          <h2
            id="inv2-po-grn-modal-title"
            className="pr-10 text-[20px] font-bold leading-tight text-white"
          >
            Purchase Orders &amp; GRNs
          </h2>
          <p className="mt-1.5 text-[13px] font-medium leading-tight text-white/95">{itemLabel}</p>
        </div>

        <div className="max-h-[min(68vh,520px)] overflow-y-auto px-5 py-5 space-y-5">
          <section className="space-y-3">
            <SectionHeader
              iconSrc={grnSectionIcon}
              title="Goods Received Notes (GRNs)"
              description="Records of received goods for this item"
              count={grnLinks.length}
            />
            {grnLinks.length > 0 ? (
              <ul className="space-y-2">
                {grnLinks.map((g) => {
                  const poNum = String(g.poNumber || "")
                    .replace(/^PO\s*#?\s*/i, "")
                    .replace(/^#+/, "")
                    .trim();
                  const poPart = poNum ? `PO # ${poNum}` : "PO —";
                  return (
                    <li key={g.grnId}>
                      <LinkCard
                        iconSrc={grnSectionIcon}
                        title={g.grnNumber}
                        subtitle={`${poPart} - Qty ${g.acceptedQty} -`}
                        status={g.status || "Received"}
                        onClick={() => onGrnClick(g.grnId)}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[12px] font-medium text-[#8B8B8B]">No goods receipts for this item yet.</p>
            )}
          </section>

          <div className="border-t border-[#E8E8E8]" />

          <section className="space-y-3">
            <SectionHeader
              iconSrc={poSectionIcon}
              title="Purchase Orders (POs)"
              description="Purchase orders for this item"
              count={poLinks.length}
            />
            {poLinks.length > 0 ? (
              <ul className="space-y-2">
                {poLinks.map((p) => (
                  <li key={p.poId}>
                    <LinkCard
                      iconSrc={poSectionIcon}
                      title={p.poNumber}
                      subtitle={`Qty ${Math.abs(p.qty)} -`}
                      status={p.status || "Open"}
                      onClick={() => onPoClick(p.poId)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12px] font-medium text-[#8B8B8B]">No purchase orders for this item yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
