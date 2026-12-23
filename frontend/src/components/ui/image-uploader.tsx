import { UploadCloud } from "lucide-react";
import { useState, type DragEvent } from "react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

interface ImageUploadFieldProps {
  value?: string | null;
  onBrowse: () => void;
  onFile: (file: File) => void;
  className?: string;
}

/** Square image dropzone: click se browse, ya file drag karke chhorein. */
export function ImageUploadField({ value, onBrowse, onFile, className }: ImageUploadFieldProps) {
  const [over, setOver] = useState(false);
  const hasFile = (e: DragEvent) => e.dataTransfer.types.includes("Files");

  return (
    <button
      type="button"
      onClick={onBrowse}
      onDragOver={(e) => {
        if (!hasFile(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!hasFile(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (!file?.type.startsWith("image/")) {
          toast.error("Please choose an image file.");
          return;
        }
        onFile(file);
      }}
      className={cn(
        "group relative aspect-square overflow-hidden rounded-lg border-2 bg-white transition-colors hover:border-[#A00000]/50",
        value ? "border-solid border-gray-200" : "border-dashed border-gray-300",
        over && "border-[#A00000] bg-[#A00000]/5",
        className
      )}
    >
      {value ? (
        <>
          <img src={value} alt="Reference" className="h-full w-full object-contain transition-opacity group-hover:opacity-50" />
          <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
            <UploadCloud className="h-8 w-8 text-white/80" />
          </span>
        </>
      ) : (
        <span className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
          <UploadCloud className="h-8 w-8 text-gray-400" />
          <span className="text-sm font-medium text-gray-900">Click to upload</span>
          <span className="text-xs text-gray-500">or drag an image here</span>
        </span>
      )}
    </button>
  );
}