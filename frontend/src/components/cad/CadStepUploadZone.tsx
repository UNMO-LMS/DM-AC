import React, { useRef, useState } from "react";
import { CloudUpload, Plus } from "lucide-react";
import { STEP_ACCEPT, validateStepFile } from "../../lib/cadUtils";
import toast from "react-hot-toast";

interface Props {
  uploading?: boolean;
  onUpload: (file: File) => void | Promise<void>;
}

export const CadStepUploadZone: React.FC<Props> = ({ uploading = false, onUpload }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file: File) => {
    const err = validateStepFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    await onUpload(file);
  };

  const openPicker = () => {
    if (!uploading) inputRef.current?.click();
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") openPicker();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={`rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
          dragOver
            ? "border-[#A00000] bg-[#FFF7F7]"
            : "border-gray-200 bg-[#F8FAFC] hover:border-gray-300 hover:bg-gray-50"
        } ${uploading ? "opacity-60 pointer-events-none" : ""}`}
      >
        <CloudUpload className="w-10 h-10 mx-auto text-slate-500 mb-3" />
        <p className="text-sm font-semibold text-gray-800">
          Drag & drop STEP files here or click to add to gallery
        </p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openPicker();
          }}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <Plus className="w-4 h-4" />
          Upload STEP
        </button>
        <p className="mt-3 text-xs text-gray-500">
          Supported: .step, .stp only (max 200MB). No PDFs on this tab.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={STEP_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.currentTarget.value = "";
        }}
      />
    </>
  );
};
