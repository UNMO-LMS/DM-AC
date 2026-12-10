import React, { useEffect, useRef, useState } from "react";
import { X, Loader2 } from "lucide-react";
import { api } from "../../../lib/api";
import { getPublicItemDetailUrl, type ItemDetailLinkKind } from "../../../lib/publicAppUrl";
import toast from "react-hot-toast";
import itemLabelIcon from "../../../assets/inventory/item-label.svg";
import printLabelIcon from "../../../assets/inventory/print-lable.svg";

interface Props {
  itemId: number;
  itemName: string;
  itemTitle: string;
  itemSubtitle: string;
  /** Where label QR codes should open (matches the catalog the user printed from). */
  detailLinkKind?: ItemDetailLinkKind;
  onClose: () => void;
}

interface GrnOption {
  grnNumber: string;
  lotNumber: string;
  receivedQty: number;
  createdAt: string;
  idLabel: string;
}

function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const fieldLabelClass =
  "text-[12px] font-medium text-[#7B7B7B] tracking-[-0.02em]";
const fieldInputClass =
  "w-full h-[40px] px-3 rounded-[8px] border border-[#E4E4E4] bg-white text-[14px] text-gray-900 placeholder:text-[#929292] focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000]/40";

export const PrintLabelModal: React.FC<Props> = ({
  itemId,
  itemName,
  itemTitle,
  itemSubtitle: initialSubtitle,
  detailLinkKind = "items",
  onClose,
}) => {
  const [loadingGrns, setLoadingGrns] = useState(false);
  const [grns, setGrns] = useState<GrnOption[]>([]);

  const [title, setTitle] = useState(itemName || itemTitle || "N/A");
  const [subtitle, setSubtitle] = useState(initialSubtitle || "");
  const [selectedGrnIndex, setSelectedGrnIndex] = useState<number>(-1);
  const [qty, setQty] = useState<string>("");

  const qrRef = useRef<HTMLDivElement>(null);

  const resolveReceivedQty = (g: any, catalogIds: Set<number>) => {
    let sum = 0;
    for (const line of g.items || []) {
      const catalogId = Number(line.itemId);
      if (Number.isFinite(catalogId) && catalogIds.has(catalogId)) {
        sum += Number(line.receivedQty || line.acceptedQty || 0);
      }
    }
    return sum;
  };

  useEffect(() => {
    let cancelled = false;
    const fetchGrns = async () => {
      setLoadingGrns(true);
      console.info("[PrintLabelModal] fetching GRNs for itemId=", itemId);
      try {
        const res = await api.get(`/api/grn/by-item/${itemId}`);
        if (cancelled) return;
        console.info("[PrintLabelModal] GRN response", {
          ok: res.data?.ok,
          count: Array.isArray(res.data?.data) ? res.data.data.length : 0,
          catalogItemIds: res.data?.catalogItemIds,
        });
        if (res.data && res.data.ok) {
          const catalogIds = new Set<number>(
            (Array.isArray(res.data.catalogItemIds) ? res.data.catalogItemIds : [itemId]).map(Number)
          );
          const labelQtyByGrnId: Record<string, number> = res.data.labelQtyByGrnId || {};
          const list = (res.data.data || [])
            .map((g: any) => {
              const fromServer = labelQtyByGrnId[String(g.id)];
              const receivedQty =
                fromServer != null && Number.isFinite(Number(fromServer))
                  ? Number(fromServer)
                  : resolveReceivedQty(g, catalogIds);
              const lot = (g.lotNumber || "").trim();
              const grn = (g.grnNumber || "").trim();
              const idLabel = lot && grn ? `${lot} . ${grn}` : lot || grn || "GRN";
              return {
                grnNumber: grn,
                lotNumber: lot,
                receivedQty,
                createdAt: g.createdAt,
                idLabel,
              };
            })
            .filter((row: GrnOption) => row.grnNumber && row.receivedQty > 0);
          console.info("[PrintLabelModal] GRN options for dropdown", list);
          setGrns(list);
        } else {
          console.warn("[PrintLabelModal] GRN API returned not ok", res.data);
        }
      } catch (err) {
        console.error("[PrintLabelModal] Failed to load GRN options", err);
      } finally {
        if (!cancelled) setLoadingGrns(false);
      }
    };
    fetchGrns();
    return () => {
      cancelled = true;
    };
  }, [itemId]);

  const handleGrnSelect = (index: number) => {
    setSelectedGrnIndex(index);
    if (index >= 0 && grns[index]) {
      setQty(String(grns[index].receivedQty));
    } else {
      setQty("");
    }
  };

  const selectedGrn = selectedGrnIndex >= 0 ? grns[selectedGrnIndex] : null;
  const grnNumber = selectedGrn ? String(selectedGrn.grnNumber || "").trim() : "";
  const qrUrl = getPublicItemDetailUrl(itemId, {
    kind: detailLinkKind,
    ...(grnNumber ? { grn: grnNumber } : {}),
  });
  useEffect(() => {
    const QRCode = (window as any).QRCode;
    if (!qrRef.current || !QRCode) return;
    qrRef.current.innerHTML = "";
    new QRCode(qrRef.current, {
      text: qrUrl,
      width: 118,
      height: 118,
      colorDark: "#000000",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.H,
    });
  }, [qrUrl]);

  const handlePrint = () => {
    const QRCode = (window as any).QRCode;
    if (!QRCode) {
      toast.error("QR library failed to load. Refresh the page and try again.");
      return;
    }

    const oldContainer = document.querySelector(".label-print-container");
    if (oldContainer) oldContainer.remove();

    const printContainer = document.createElement("div");
    printContainer.className = "label-print-container";

    const labelDoc = document.createElement("div");
    labelDoc.id = "labelPreviewDocument";

    const grnLabel = selectedGrn ? selectedGrn.idLabel : "No Batch";
    const qtyText = selectedGrn && qty ? `QTY: ${escapeHtml(qty)}` : "";

    labelDoc.innerHTML = `
       <div class="label-info-col">
          <h1 class="label-title-text">${escapeHtml(title)}</h1>
          <p class="label-subtitle-text">${escapeHtml(subtitle)}</p>
          <div class="label-meta-row">
            <div class="label-grn-text">${escapeHtml(grnLabel)}</div>
            ${
              qtyText
                ? `<div class="label-qty-text">${qtyText}</div>`
                : ""
            }
          </div>
       </div>
       <div class="label-qr-col">
         <div id="printQrCode" class="label-qr-inner"></div>
         <div class="label-qr-caption">Scan to verify</div>
       </div>
    `;

    printContainer.appendChild(labelDoc);
    document.body.appendChild(printContainer);

    const printQrEl = document.getElementById("printQrCode");
    if (printQrEl) {
      new QRCode(printQrEl, {
        text: qrUrl,
        width: 100,
        height: 100,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H,
      });
    }

    document.body.classList.add("printing-label");

    setTimeout(() => {
      try {
        window.print();
      } catch (e) {
        console.error(e);
      }
      setTimeout(() => {
        document.body.classList.remove("printing-label");
        printContainer.remove();
      }, 100);
    }, 500);
  };

  const batchLabel = selectedGrn ? selectedGrn.idLabel : "No Batch";

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div
        className="bg-white rounded-[15px] shadow-xl w-full max-w-[557px] overflow-hidden border border-[#D7D7D7]"
        role="dialog"
        aria-labelledby="generate-item-label-title"
      >
        <div
          className="relative flex items-center gap-3 h-16 px-6 bg-[#A00000] rounded-t-[14px] shadow-[inset_0_4px_11px_4px_rgba(0,0,0,0.12)]"
        >
          <img src={itemLabelIcon} alt="" className="w-[23px] h-[23px] shrink-0" aria-hidden />
          <h3
            id="generate-item-label-title"
            className="text-[18px] font-bold text-white leading-tight flex-1 min-w-0"
          >
            Generate Item Label
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 shrink-0"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 flex flex-col sm:flex-row gap-6 sm:gap-5">
          <div className="flex-1 min-w-0 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className={fieldLabelClass}>Item Name</label>
              <input
                type="text"
                className={fieldInputClass}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={fieldLabelClass}>Item Subtitle</label>
              <input
                type="text"
                className={fieldInputClass}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={fieldLabelClass}>Select Batch (GRN)</label>
              {loadingGrns ? (
                <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                  <Loader2 size={16} className="animate-spin" /> Loading batches...
                </div>
              ) : (
                <select
                  className={`${fieldInputClass} appearance-none bg-[length:14px] bg-[right_12px_center] bg-no-repeat`}
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23929292' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
                  }}
                  value={selectedGrnIndex}
                  onChange={(e) => handleGrnSelect(Number(e.target.value))}
                >
                  <option value={-1}>No</option>
                  {grns.map((g, idx) => (
                    <option key={`${g.grnNumber}-${g.lotNumber}-${idx}`} value={idx}>
                      {g.idLabel} - Qty: {g.receivedQty} ({g.createdAt ? new Date(g.createdAt).toLocaleDateString() : "—"})
                    </option>
                  ))}
                </select>
              )}
              {!loadingGrns && grns.length === 0 ? (
                <p className="text-[11px] text-[#929292] leading-snug">
                  No goods receipts found for this item (including size rows under a tooling group).
                  Check the server terminal for <code className="text-[10px]">[GRN listByItem]</code> logs.
                </p>
              ) : null}
            </div>
            {selectedGrn ? (
              <div className="flex flex-col gap-1.5">
                <label className={fieldLabelClass}>Quantity (from GRN)</label>
                <input
                  type="number"
                  min={0}
                  className={`${fieldInputClass} bg-[#F6F7F8] text-gray-700`}
                  value={qty}
                  readOnly
                  aria-readonly
                />
              </div>
            ) : null}
          </div>

          <div className="w-full sm:w-[235px] shrink-0 rounded-[14px] border border-gray-100 shadow-[0_0_1px_rgba(0,0,0,0.25)] overflow-hidden bg-white">
            <div className="h-[43px] bg-[#F6F7F8] rounded-t-[14px] flex items-center justify-center">
              <span className="text-[13px] font-semibold text-black">Label Preview</span>
            </div>
            <div className="px-4 pb-4 pt-3 flex flex-col items-center">
              <div className="w-[140px] h-[140px] rounded-[7px] bg-[#F6F6F6] shadow-[0_0_1px_rgba(0,0,0,0.25)] flex items-center justify-center p-2">
                <div ref={qrRef} className="label-qr-col !w-[118px] !h-[118px] !border-0 !bg-transparent" />
              </div>
              <p className="mt-2 text-[8px] font-semibold tracking-wide text-slate-400 uppercase text-center">
                Scan to verify
              </p>
              <p className="mt-3 text-[13px] font-bold text-[#0F172A] text-center leading-tight max-w-full break-words font-[Poppins,Inter,sans-serif]">
                {title || "—"}
              </p>
              {subtitle ? (
                <p className="mt-1 text-[10px] text-slate-500 text-center leading-snug max-w-full break-words">
                  {subtitle}
                </p>
              ) : null}
              <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
                <span className="inline-flex items-center justify-center min-h-[26px] px-3 rounded-[5px] bg-[#A00000] text-white text-[10px] font-semibold">
                  {batchLabel}
                </span>
                {selectedGrn && qty ? (
                  <span className="inline-flex items-center justify-center min-h-[26px] px-2.5 rounded-[5px] border border-slate-200 bg-white text-[10px] font-semibold text-[#0F172A]">
                    Qty:{qty}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E8E8E8] flex justify-end gap-3 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="h-[35px] min-w-[91px] px-4 border border-[#E8E8E8] rounded-[9px] text-[11px] font-normal text-[#9D9D9D] hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-2 h-[36px] min-w-[138px] px-4 bg-[#A00000] text-white rounded-[9px] text-[12px] font-medium hover:bg-[#8A0000]"
          >
            <img src={printLabelIcon} alt="" className="w-[19px] h-[19px] shrink-0" aria-hidden />
            Print Label
          </button>
        </div>
      </div>
    </div>
  );
};
