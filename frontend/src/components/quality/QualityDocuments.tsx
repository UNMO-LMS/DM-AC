import React, { useRef } from "react";
import { UploadCloud, X, FileText, Image as ImageIcon } from "lucide-react";

interface QualityDocumentsProps {
  files: any[];
  onChange: (files: any[]) => void;
  compact?: boolean;
}

export const QualityDocuments: React.FC<QualityDocumentsProps> = ({ files, onChange, compact = false }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files).map((f) => ({
        name: f.name,
        path: URL.createObjectURL(f),
        file: f,
      }));
      onChange([...files, ...newFiles]);
    }
  };

  const removeFile = (index: number) => {
    const newFiles = [...files];
    newFiles.splice(index, 1);
    onChange(newFiles);
  };

  const isImage = (name: string) => {
    return /\.(jpg|jpeg|png|gif|webp)$/i.test(name);
  };

  return (
    <div className={`w-full ${compact ? "space-y-2" : "space-y-4"}`}>
      <div
        className={`w-full border-2 border-dashed border-[#e6e4e2] rounded-xl flex flex-col items-center justify-center hover:bg-gray-50 transition-colors cursor-pointer ${
          compact ? "py-5 px-4" : "p-8"
        }`}
        onClick={() => fileInputRef.current?.click()}
      >
        {!compact && (
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-3 text-[#A00000]">
            <UploadCloud className="w-6 h-6" />
          </div>
        )}
        <div className="text-center">
          <p className={compact ? "text-[12px] text-gray-500 m-0" : "text-sm font-semibold text-gray-700"}>
            {compact ? (
              <>Drag &amp; drop or <span className="text-[#A00000] font-semibold">browse</span></>
            ) : "Click to upload or drag and drop"}
          </p>
          {!compact && <p className="text-xs text-gray-500 mt-1">SVG, PNG, JPG or PDF</p>}
        </div>
        <input
          type="file"
          multiple
          className="hidden"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*,.pdf,.doc,.docx"
        />
      </div>

      {files.length > 0 && (
        <div className={compact ? "space-y-2" : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mt-2"}>
          {files.map((file, idx) => (
            <div key={idx} className={`relative group rounded-lg border border-[#e6e4e2] bg-[#fafafa] flex items-center gap-2 ${compact ? "p-2 text-[11.5px]" : "rounded-xl p-3 gap-3 hover:shadow-md"}`}>
              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0 text-gray-500">
                {isImage(file.name) ? <ImageIcon className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-800 truncate" title={file.name}>
                  {file.name}
                </p>
                <p className="text-xs text-gray-500 mt-0.5 truncate">
                  Added just now
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(idx);
                }}
                className="opacity-0 group-hover:opacity-100 absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full p-1 hover:bg-red-200 transition-all shadow-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
