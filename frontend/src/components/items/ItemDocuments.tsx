import React, { useRef, useState } from "react";
import { UploadCloud, X, Star } from "lucide-react";
import toast from "react-hot-toast";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { uploadPathsEqual } from "../../lib/itemDetailUtils";
import { documentAlreadyAttached } from "../../lib/lineDocuments";

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  existingAttachments?: string[];
  onRemoveExisting?: (path: string) => void;
  readOnly?: boolean;
  currentCoverImage?: string | null;
  onSetCoverImage?: (path: string) => void;
}

const fileKey = (f: File) => `${f.name}::${f.size}::${f.lastModified}`;

export const ItemDocuments: React.FC<Props> = ({
  files,
  onChange,
  existingAttachments = [],
  onRemoveExisting,
  readOnly = false,
  currentCoverImage,
  onSetCoverImage,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFiles = (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const arr = Array.from(fileList);
    if (!arr.length) return;
    const existingForDup = [
      ...existingAttachments.map((path) => ({ name: path.split("/").pop() || path, path })),
      ...files.map((f) => ({ name: f.name, path: f.name })),
    ];
    const seen = new Set(files.map(fileKey));
    const next = [...files];
    let duplicateCount = 0;
    for (const f of arr) {
      if (documentAlreadyAttached(existingForDup, f.name)) {
        duplicateCount += 1;
        continue;
      }
      const key = fileKey(f);
      if (seen.has(key)) {
        duplicateCount += 1;
        continue;
      }
      seen.add(key);
      existingForDup.push({ name: f.name, path: f.name });
      next.push(f);
    }
    if (duplicateCount > 0) {
      toast.error("The same file already exists.");
    }
    if (next.length !== files.length) onChange(next);
  };

  return (
    <div>
      {!readOnly && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragOver ? "border-[#A00000] bg-[#FDF2F2]" : "border-gray-200 bg-gray-50/50 hover:bg-gray-50"
          }`}
        >
          <div className="w-12 h-12 mx-auto rounded-full bg-[#D1D5DB] bg-opacity-30 flex items-center justify-center text-gray-500 mb-3">
            <UploadCloud size={24} className="text-gray-600" />
          </div>
          <p className="text-[15px] text-gray-900 font-semibold mt-4">Drag & Drop files here</p>
          <p className="text-[13px] text-gray-500 mt-1">
            or <span className="text-[#A00000] font-semibold hover:underline">browse files</span> from computer
          </p>
          <div className="flex items-center justify-center gap-2 mt-4 text-[11px] font-semibold text-gray-400">
            {["PDF", "DOC", "PNG", "DOCX"].map((t) => (
              <span key={t} className="border border-gray-200 bg-white rounded-md px-3 py-1 shadow-sm">
                .{t}
              </span>
            ))}
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {(existingAttachments.length > 0 || files.length > 0) && (
        <div className="mt-4 space-y-2">
          {existingAttachments.map((path, idx) => {
            const isCover = uploadPathsEqual(path, currentCoverImage);

            return (
              <div
                key={`existing-${path}-${idx}`}
                className={`flex items-center justify-between border rounded-xl px-4 py-3 transition-all ${
                  isCover ? "bg-amber-50/50 border-amber-300 shadow-xs" : "bg-[#F8FAFC] border-gray-200"
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <AttachmentPreview
                    path={path}
                    name={path.split("/").pop() || path}
                    className="min-w-0 flex-1"
                    thumbnailClassName="h-10 w-10"
                    compact
                    showHoverPreview
                  />
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {isCover ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold shadow-2xs">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                      Cover Image
                    </span>
                  ) : onSetCoverImage && !readOnly ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetCoverImage(path);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-amber-50 text-gray-700 hover:text-amber-800 border border-gray-200 hover:border-amber-300 text-xs font-semibold shadow-2xs transition-all"
                      title="Set this attachment as the main item cover image"
                    >
                      <Star className="w-3.5 h-3.5 text-gray-400" />
                      Set as Cover
                    </button>
                  ) : null}

                  <span className="text-[13px] font-semibold text-emerald-600 flex items-center gap-1.5">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    Attached
                  </span>
                  {!readOnly && onRemoveExisting && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveExisting(path);
                      }}
                      className="text-gray-400 hover:text-red-600 w-7 h-7 bg-white border border-gray-200 rounded flex items-center justify-center shadow-sm"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {files.map((f, i) => {
            const objectUrl = URL.createObjectURL(f);
            return (
              <div
                key={`${fileKey(f)}-${i}`}
                className="flex items-center justify-between bg-[#F8FAFC] border border-gray-200 rounded-xl px-4 py-3"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <AttachmentPreview
                    path={objectUrl}
                    name={f.name}
                    className="min-w-0"
                    thumbnailClassName="h-10 w-10 rounded-lg"
                    compact
                    showHoverPreview
                  />
                  <div className="min-w-0 flex flex-col justify-center">
                    <span className="text-sm font-semibold text-gray-800 truncate block">
                      {f.name}
                    </span>
                    <span className="text-[12px] text-gray-500">
                      {(f.size / (1024 * 1024)).toFixed(1)}MB - Ready
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-[13px] font-semibold text-emerald-600 flex items-center gap-1.5">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    Ready
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange(files.filter((_, idx) => idx !== i));
                      }}
                      className="text-gray-400 hover:text-red-600 w-7 h-7 bg-white border border-gray-200 rounded flex items-center justify-center shadow-sm"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
