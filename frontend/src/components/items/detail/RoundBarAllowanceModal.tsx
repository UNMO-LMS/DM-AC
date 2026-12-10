import React, { useState, useEffect } from "react";
import { X, Scissors } from "lucide-react";

interface RoundBarAllowanceModalProps {
  open: boolean;
  onClose: () => void;
  kerf: number;
  facing: number;
  spacing?: number;
  margin?: number;
  cleanup?: number;
  /** Block only: discrete = clean-up; cut = kerf + facing (+ clean-up optional). */
  blockMode?: "discrete" | "cut";
  onSave: (
    kerf: number,
    facing: number,
    spacing?: number,
    margin?: number,
    cleanup?: number,
    minReusable?: number
  ) => void;
  readOnly?: boolean;
  materialForm?: string;
  minReusable?: number;
}

export const RoundBarAllowanceModal: React.FC<RoundBarAllowanceModalProps> = ({
  open,
  onClose,
  kerf: initialKerf,
  facing: initialFacing,
  spacing: initialSpacing = 5,
  margin: initialMargin = 10,
  cleanup: initialCleanup = 3,
  minReusable: initialMinReusable = 300,
  blockMode = "discrete",
  onSave,
  readOnly = false,
  materialForm = "Round Bar",
}) => {
  const isBlock = materialForm === "Block" || materialForm === "Billet / Block / Flat";
  const isBlockCut = isBlock && blockMode === "cut";
  const isSheet = !isBlock && (materialForm === "Sheet" || materialForm === "Sheet / Plate");
  const isHollow = materialForm === "Hollow Bar";
  const isHex =
    materialForm === "Hex" ||
    materialForm === "Hex / Profile Bar" ||
    materialForm === "Hex / Structural Profile";
  const badgeLabel = isHex ? "Hex" : materialForm || "Round Bar";

  const [kerf, setKerf] = useState<string>(String(initialKerf ?? (isSheet ? 1.5 : 3)));
  const [facing, setFacing] = useState<string>(String(initialFacing ?? 2));
  const [spacing, setSpacing] = useState<string>(String(initialSpacing ?? 5));
  const [margin, setMargin] = useState<string>(String(initialMargin ?? 10));
  const [cleanup, setCleanup] = useState<string>(String(initialCleanup ?? 3));
  const [minReusable, setMinReusable] = useState<string>(String(initialMinReusable ?? 300));
  const cleanupNum = Math.max(0, parseFloat(cleanup) || 0);
  const cleanupWarn = isBlock && (cleanupNum < 3 || cleanupNum > 5);

  useEffect(() => {
    if (open) {
      setKerf(String(initialKerf ?? (isSheet ? 1.5 : 3)));
      setFacing(String(initialFacing ?? 2));
      setSpacing(String(initialSpacing ?? 5));
      setMargin(String(initialMargin ?? 10));
      setCleanup(String(initialCleanup ?? 3));
      setMinReusable(String(initialMinReusable ?? 300));
    }
  }, [
    open,
    initialKerf,
    initialFacing,
    initialSpacing,
    initialMargin,
    initialCleanup,
    initialMinReusable,
    isSheet,
    isBlock,
  ]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const k = Math.max(0, parseFloat(kerf) || 0);
    const f = Math.max(0, parseFloat(facing) || 0);
    const s = Math.max(0, parseFloat(spacing) || 0);
    const m = Math.max(0, parseFloat(margin) || 0);
    const c = Math.max(0, parseFloat(cleanup) || 0);
    const mr = Math.max(0, parseFloat(minReusable) || 300);
    onSave(k, f, s, m, c, mr);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-gray-100 flex items-start justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isBlock
                  ? "bg-red-50 border border-red-200 text-red-600"
                  : isHex
                  ? "bg-pink-50 border border-pink-200 text-pink-700"
                  : isSheet
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                  : isHollow
                  ? "bg-indigo-50 border border-indigo-200 text-indigo-700"
                  : "bg-amber-50 border border-amber-200 text-amber-700"
              }`}
            >
              <Scissors size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-gray-900">Allowance</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    isBlock
                      ? "bg-red-50 text-red-600 border border-red-200"
                      : isHex
                      ? "bg-pink-50 text-pink-700 border border-pink-200"
                      : isSheet
                      ? "bg-emerald-100 text-emerald-800"
                      : isHollow
                      ? "bg-indigo-100 text-indigo-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {badgeLabel}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {isBlockCut
                  ? "Set kerf and facing for cutting multiple parts from one billet."
                  : isBlock
                  ? "Set the extra material reserved for machining block surfaces to the required finish."
                  : isHex
                  ? "Set the default allowances for cutting hex / profile bars."
                  : isSheet
                  ? "Set the default allowances for cutting sheet or plate."
                  : isHollow
                  ? "Set the default allowances for cutting hollow bars, tubes, or pipes."
                  : "Set the default allowances for cutting round bars or rods."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave}>
          <div className="p-6 space-y-4">
            {isBlock ? (
              <>
                {!isBlockCut && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Machining Clean-up Allowance
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        disabled={readOnly}
                        value={cleanup}
                        onChange={(e) => setCleanup(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                        placeholder="3"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                        mm
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">
                      Extra material for machining finish (default 3 mm; expected 3–5).
                    </p>
                    {cleanupWarn && (
                      <p className="text-[11px] text-amber-700 mt-1">
                        Outside expected 3–5 mm range — allowed, please confirm.
                      </p>
                    )}
                  </div>
                )}
                {isBlockCut && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Default Kerf (Blade)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          disabled={readOnly}
                          value={kerf}
                          onChange={(e) => setKerf(e.target.value)}
                          className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                          placeholder="3"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                          mm
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Material lost due to cutting blade when cutting from billet.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Default Facing Allowance
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          disabled={readOnly}
                          value={facing}
                          onChange={(e) => setFacing(e.target.value)}
                          className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                          placeholder="2"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                          mm
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Extra material reserved to clean up cut ends.
                      </p>
                    </div>
                  </>
                )}
              </>
            ) : isSheet ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Default Beam Kerf
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={readOnly}
                      value={kerf}
                      onChange={(e) => setKerf(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                      placeholder="1.5"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                      mm
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Material removed by cutting beam or jet.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Part-to-Part Spacing (Web)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={readOnly}
                      value={spacing}
                      onChange={(e) => setSpacing(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                      placeholder="5"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                      mm
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Minimum gap between the parts on the sheet.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Sheet Border Margin
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={readOnly}
                      value={margin}
                      onChange={(e) => setMargin(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                      placeholder="10"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                      mm
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Space reserved along the outer edges of the sheet.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Default Kerf (Blade)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={readOnly}
                      value={kerf}
                      onChange={(e) => setKerf(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                      placeholder="3"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                      mm
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Material lost due to cutting blade.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Default Facing Allowance
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={readOnly}
                      value={facing}
                      onChange={(e) => setFacing(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                      placeholder="2"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                      mm
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Extra material reserved to clean up the cut ends.
                  </p>
                </div>

                {!isHex && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Minimum reusable length
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        disabled={readOnly}
                        value={minReusable}
                        onChange={(e) => setMinReusable(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-500"
                        placeholder="300"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">
                        mm
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">
                      Leftover shorter than this is scrap; longer returns to stock (not charged).
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
            {!readOnly && (
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] transition-colors shadow-sm"
              >
                Save Changes
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
