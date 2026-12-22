import React, { useEffect, useRef, useState } from "react";
import { Modal } from "antd";
import { Crop, ImagePlus, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import { fetchAuthenticatedBlobUrl } from "@/lib/fetchAuthenticatedBlob";
import { Cropper, CropperCropArea, CropperDescription, CropperImage } from "./image-crop";

const MAX_MB = 5;
const MAX_OUTPUT_PX = 1200;

type Area = { x: number; y: number; width: number; height: number };
type Source = { src: string; name: string; type: string; release: () => void };

interface Props {
  /** What is shown inside the box when there is already a cover. */
  children?: React.ReactNode;
  /** Path of the current cover if it is an image, so it can be cropped again. */
  currentImagePath?: string | null;
  uploading: boolean;
  onFile: (file: File) => void;
}

async function cropToFile(source: Source, area: Area): Promise<File> {
  const image = new Image();
  image.src = source.src;
  await image.decode();
  const size = Math.max(1, Math.round(Math.min(area.width, MAX_OUTPUT_PX)));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = Math.max(1, Math.round((size * area.height) / area.width));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas not supported");
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  const type = source.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
  if (!blob) throw new Error("Could not crop the image");
  const base = source.name.replace(/\.[^.]+$/, "") || "item-image";
  return new File([blob], `${base}-cropped.${type === "image/jpeg" ? "jpg" : "png"}`, { type });
}

export default function ItemImageUpload({ children, currentImagePath, uploading, onFile }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [source, setSource] = useState<Source | null>(null);
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);

  // Free the object URL when the crop window closes or the image changes.
  useEffect(() => () => source?.release(), [source]);

  const open = (next: Source) => {
    setZoom(1);
    setArea(null);
    setSource(next);
  };

  const pick = (file: File | undefined) => {
    if (!file || uploading) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`Image must be less than ${MAX_MB}MB`);
      return;
    }
    const src = URL.createObjectURL(file);
    open({ src, name: file.name, type: file.type, release: () => URL.revokeObjectURL(src) });
  };

  const cropCurrent = async () => {
    if (!currentImagePath) return;
    try {
      const { objectUrl, revoke } = await fetchAuthenticatedBlobUrl(currentImagePath);
      const { type } = await (await fetch(objectUrl)).blob();
      const name = (currentImagePath.split("/").pop() ?? "").replace(/^\d{10,}-\d+-/, "");
      open({ src: objectUrl, name, type, release: revoke });
    } catch {
      toast.error("Could not load the image");
    }
  };

  const save = async () => {
    if (!source || !area) return;
    setBusy(true);
    try {
      onFile(await cropToFile(source, area));
      setSource(null);
    } catch {
      toast.error("Could not crop the image");
    } finally {
      setBusy(false);
    }
  };

  const browse = () => {
    if (!uploading) inputRef.current?.click();
  };

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <button
        type="button"
        onClick={browse}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files[0]);
        }}
        aria-label="Upload item image"
        className={cn(
          "group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border bg-zinc-100 transition",
          dragging ? "border-[#A00000] bg-[#FDF2F2] shadow-lg" : "border-zinc-300 hover:border-[#A00000]"
        )}
      >
        {children ?? (
          <span className="flex flex-col items-center gap-2 px-3 text-zinc-500">
            <ImagePlus className="h-12 w-12 text-zinc-400" />
            <span className="text-sm font-semibold">Click or drag an image</span>
            <span className="text-xs">JPG, PNG. Max {MAX_MB}MB</span>
          </span>
        )}
        {(dragging || uploading) && (
          <span className="absolute inset-0 flex items-center justify-center gap-2 bg-white/85 text-sm font-semibold text-[#A00000]">
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Drop image"}
          </span>
        )}
      </button>

      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={browse} disabled={uploading} className="inline-flex h-8 items-center rounded-full border border-[#E4E4E2] px-4 text-[12.5px] font-semibold text-[#A00000] hover:bg-[#FDF2F2] disabled:opacity-60">
          {uploading ? "Uploading..." : children ? "Change image" : "Upload image"}
        </button>
        {currentImagePath && (
          <button type="button" onClick={() => void cropCurrent()} disabled={uploading} className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E4E4E2] px-3 text-[12.5px] font-semibold text-[#A00000] hover:bg-[#FDF2F2] disabled:opacity-60">
            <Crop className="h-3.5 w-3.5" /> Crop
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <Modal
        title="Crop image"
        open={source !== null}
        onCancel={() => setSource(null)}
        onOk={() => void save()}
        okText="Save image"
        okButtonProps={{ disabled: !area, loading: busy, style: { background: "#A00000" } }}
        destroyOnHidden
      >
        {source && (
          <div className="flex flex-col gap-4">
            <Cropper key={source.src} image={source.src} aspectRatio={1} zoom={zoom} onZoomChange={setZoom} onCropChange={setArea} className="h-80 rounded-lg bg-zinc-900">
              <CropperDescription />
              <CropperImage />
              <CropperCropArea />
            </Cropper>
            <label className="flex items-center gap-3 text-sm">
              Zoom
              <input type="range" min={1} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="min-w-0 flex-1 accent-[#A00000]" />
              <span className="w-10 text-right tabular-nums">{zoom.toFixed(1)}x</span>
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}
