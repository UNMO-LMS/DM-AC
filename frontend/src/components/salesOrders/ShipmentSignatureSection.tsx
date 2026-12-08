import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  signatureTemplateService,
  type ShipmentSignaturePayload,
  type SignatureTemplateListItem,
} from "../../api/signatureTemplateService";

const SCRIPT_PREVIEW_FONT = '"Great Vibes", "Segoe Script", "Brush Script MT", cursive';

/** Crop to ink bounds and export PNG with transparent background (no white box on invoice PDF). */
function exportTrimmedSignaturePng(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const w = canvas.width;
  const h = canvas.height;
  const { data } = ctx.getImageData(0, 0, w, h);
  let top = h;
  let left = w;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha > 12) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (right < left || bottom < top) return null;
  const pad = Math.max(2, Math.round((window.devicePixelRatio || 1) * 3));
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  right = Math.min(w - 1, right + pad);
  bottom = Math.min(h - 1, bottom + pad);
  const tw = right - left + 1;
  const th = bottom - top + 1;
  const out = document.createElement("canvas");
  out.width = tw;
  out.height = th;
  const outCtx = out.getContext("2d");
  if (!outCtx) return null;
  outCtx.clearRect(0, 0, tw, th);
  outCtx.drawImage(canvas, left, top, tw, th, 0, 0, tw, th);
  return out.toDataURL("image/png");
}

type Mode = "draw" | "type" | "saved";

type Props = {
  value: ShipmentSignaturePayload | null;
  onChange: (sig: ShipmentSignaturePayload | null) => void;
  selectedTemplateId: number | null;
  onSelectTemplateId: (id: number | null) => void;
  /** Tighter layout for SO associated-records rail. */
  compact?: boolean;
};

export const ShipmentSignatureSection: React.FC<Props> = ({
  value,
  onChange,
  selectedTemplateId,
  onSelectTemplateId,
  compact = false,
}) => {
  const [mode, setMode] = useState<Mode>("type");
  const [typedName, setTypedName] = useState("");
  const [templates, setTemplates] = useState<SignatureTemplateListItem[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [saveLabel, setSaveLabel] = useState("My signature");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      const list = await signatureTemplateService.list();
      setTemplates(list);
    } catch {
      toast.error("Could not load saved signatures");
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * ratio);
    canvas.height = Math.floor(rect.height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  useEffect(() => {
    if (mode === "draw") {
      initCanvas();
    }
  }, [mode, initCanvas]);

  const exportDrawn = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = exportTrimmedSignaturePng(canvas) || canvas.toDataURL("image/png");
    const sig: ShipmentSignaturePayload = {
      kind: "drawn",
      payload: dataUrl,
      displayName: "Signed",
    };
    onChange(sig);
    onSelectTemplateId(null);
  };

  const applyTyped = () => {
    const name = typedName.trim();
    if (!name) {
      onChange(null);
      return;
    }
    onChange({ kind: "typed", payload: name, displayName: name });
    onSelectTemplateId(null);
  };

  const clearCanvas = () => {
    initCanvas();
    onChange(null);
    onSelectTemplateId(null);
  };

  const pointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawing.current = true;
    canvasRef.current?.setPointerCapture(e.pointerId);
    const { x, y } = pointerPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = pointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    if (!drawing.current) return;
    drawing.current = false;
    exportDrawn();
  };

  const handleSelectTemplate = async (id: number) => {
    if (!id) {
      onSelectTemplateId(null);
      onChange(null);
      return;
    }
    onSelectTemplateId(id);
    onChange(null);
    try {
      const t = await signatureTemplateService.getPayload(id);
      if (t.kind === "typed") {
        setTypedName(t.payload);
        onChange({ kind: "typed", payload: t.payload, displayName: t.payload });
      } else {
        onChange({ kind: "drawn", payload: t.payload, displayName: t.label || "Signed" });
      }
    } catch {
      toast.error("Could not load saved signature");
    }
  };

  const handleSaveTemplate = async () => {
    if (!value) {
      toast.error("Add a signature first");
      return;
    }
    try {
      await signatureTemplateService.create(
        saveLabel.trim() || "My signature",
        value.kind,
        value.payload
      );
      toast.success("Signature saved");
      await loadTemplates();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save signature");
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      await signatureTemplateService.delete(id);
      if (selectedTemplateId === id) {
        onSelectTemplateId(null);
        onChange(null);
      }
      await loadTemplates();
    } catch {
      toast.error("Failed to delete template");
    }
  };

  const hasSignature = Boolean(value?.payload?.trim()) || Boolean(selectedTemplateId);

  const rootClass = compact
    ? "so-dispatch-signature"
    : "rounded-xl border border-gray-200 bg-gray-50/80 p-3 space-y-3";
  const tabActive = compact
    ? "so-dispatch-signature__tab so-dispatch-signature__tab--active"
    : "px-2.5 py-1 rounded-md text-[11px] font-semibold border bg-red-700 text-white border-red-700";
  const tabIdle = compact
    ? "so-dispatch-signature__tab"
    : "px-2.5 py-1 rounded-md text-[11px] font-semibold border bg-white text-gray-700 border-gray-200";
  const inputClass = compact
    ? "so-dispatch-field__input w-full"
    : "w-full text-sm px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 outline-none";

  return (
    <div className={rootClass}>
      <div className="flex items-center justify-between gap-2">
        <p className={compact ? "so-dispatch-field__label m-0" : "text-[11px] font-bold text-gray-800 m-0"}>
          Authorisation signature <span className="text-[#9E0B14]">*</span>
        </p>
        {!hasSignature ? (
          <span className="so-dispatch-signature__badge so-dispatch-signature__badge--required">Required</span>
        ) : (
          <span className="so-dispatch-signature__badge so-dispatch-signature__badge--ready">Ready</span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["type", "draw", "saved"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              if (m !== "saved") onSelectTemplateId(null);
            }}
            className={mode === m ? tabActive : tabIdle}
          >
            {m === "type" ? "Type name" : m === "draw" ? "Draw" : "Saved"}
          </button>
        ))}
      </div>

      {mode === "type" ? (
        <div className="space-y-2">
          <input
            type="text"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            onBlur={applyTyped}
            placeholder="Your full name"
            className={inputClass}
          />
          {typedName.trim() ? (
            <p
              className="text-2xl text-gray-900 px-1"
              style={{ fontFamily: SCRIPT_PREVIEW_FONT }}
            >
              {typedName.trim()}
            </p>
          ) : null}
        </div>
      ) : null}

      {mode === "draw" ? (
        <div className="space-y-2">
          <canvas
            ref={canvasRef}
            className="w-full h-[120px] rounded-lg border border-gray-300 bg-[#fff5f5] touch-none cursor-crosshair"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          />
          <button
            type="button"
            onClick={clearCanvas}
            className="text-[11px] font-semibold text-gray-600 hover:text-gray-900"
          >
            Clear drawing
          </button>
        </div>
      ) : null}

      {mode === "saved" ? (
        <div className="space-y-2">
          {loadingTemplates ? (
            <div className="flex items-center gap-2 text-xs text-gray-500 py-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </div>
          ) : templates.length === 0 ? (
            <p className="text-xs text-gray-500">No saved signatures yet.</p>
          ) : (
            <ul className="space-y-1 max-h-32 overflow-y-auto">
              {templates.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSelectTemplate(t.id)}
                    className={`flex-1 text-left text-xs px-2 py-1.5 rounded-md border ${
                      selectedTemplateId === t.id
                        ? "border-red-600 bg-red-50"
                        : "border-gray-200 bg-white"
                    }`}
                  >
                    {t.label}{" "}
                    <span className="text-gray-400">({t.kind === "typed" ? "typed" : "drawn"})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTemplate(t.id)}
                    className="p-1 text-gray-400 hover:text-red-600"
                    aria-label="Delete template"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {value && mode !== "saved" ? (
        <div className="flex flex-wrap items-end gap-2 pt-1 border-t border-gray-200">
          <input
            type="text"
            value={saveLabel}
            onChange={(e) => setSaveLabel(e.target.value)}
            className="flex-1 min-w-[120px] text-xs px-2 py-1 border border-gray-200 rounded"
            placeholder="Template name"
          />
          <button
            type="button"
            onClick={() => void handleSaveTemplate()}
            className="text-xs font-semibold text-red-700 hover:text-red-900"
          >
            Save for reuse
          </button>
        </div>
      ) : null}
    </div>
  );
};
