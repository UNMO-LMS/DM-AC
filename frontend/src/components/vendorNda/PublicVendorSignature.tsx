import React, { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
};

function exportPng(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return canvas.toDataURL("image/png");
}

export const PublicVendorSignature: React.FC<Props> = ({ value, onChange }) => {
  const [mode, setMode] = useState<"type" | "draw">("draw");
  const [typed, setTyped] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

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
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#111";
  }, []);

  useEffect(() => {
    if (mode === "draw") initCanvas();
  }, [mode, initCanvas]);

  const onPointerDown = (e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawing.current = true;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawing.current = false;
    const canvas = canvasRef.current;
    if (canvas) onChange(exportPng(canvas));
  };

  useEffect(() => {
    if (mode !== "type" || !typed.trim()) {
      if (mode === "type") onChange(null);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 120;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#111";
    ctx.font = '48px "Segoe Script", "Brush Script MT", cursive';
    ctx.textBaseline = "middle";
    ctx.fillText(typed.trim(), 16, 60);
    onChange(canvas.toDataURL("image/png"));
  }, [typed, mode, onChange]);

  return (
    <div className="space-y-2">
      <div className="flex gap-2 text-sm">
        <button
          type="button"
          className={`px-3 py-1 rounded border ${mode === "draw" ? "bg-gray-900 text-white" : "bg-white"}`}
          onClick={() => setMode("draw")}
        >
          Draw
        </button>
        <button
          type="button"
          className={`px-3 py-1 rounded border ${mode === "type" ? "bg-gray-900 text-white" : "bg-white"}`}
          onClick={() => setMode("type")}
        >
          Type
        </button>
        <button
          type="button"
          className="px-3 py-1 rounded border text-red-700"
          onClick={() => {
            setTyped("");
            onChange(null);
            if (canvasRef.current) {
              const ctx = canvasRef.current.getContext("2d");
              ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
            }
          }}
        >
          Clear
        </button>
      </div>
      {mode === "draw" ? (
        <canvas
          ref={canvasRef}
          className="w-full h-32 border rounded bg-white touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        />
      ) : (
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Type your name"
          className="w-full border rounded px-3 py-2"
        />
      )}
      {value ? (
        <div className="space-y-1">
          <p className="text-xs text-green-700">Signature captured</p>
          <img
            src={value}
            alt="Your signature preview"
            className="max-h-28 w-full max-w-sm border rounded bg-white object-contain"
          />
        </div>
      ) : null}
    </div>
  );
};