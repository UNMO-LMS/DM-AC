import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useCallback, useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { AttachmentPreview } from "../../components/shared/AttachmentPreview";
import { normalizeUploadPath } from "../../lib/itemDetailUtils";
import { useFileDropzone } from "../../hooks/useFileDropzone";

export interface POFile {
  name: string;
  path: string;
}

interface Props {
  files: POFile[];
  onChange: (files: POFile[]) => void;
  readOnly?: boolean;
  compact?: boolean;
}

const fileName = (path: string) => path.split("/").pop() || path;

const openUploadedFile = (path: string) => {
  const url = normalizeUploadPath(path);
  if (!url) return;
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
};

export const PurchaseOrderDocuments: React.FC<Props> = ({ files, onChange, readOnly = false, compact = false }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  const uploadingRef = useRef(false);
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(
    async (fileList: FileList | File[]) => {
      const arr = Array.from(fileList);
      if (!arr.length) return;
      if (uploadingRef.current) return;
      uploadingRef.current = true;
      setUploading(true);
      try {
        const uploaded: POFile[] = [];
        for (const file of arr) {
          const form = new FormData();
          form.append("entityType", "PurchaseOrder");
          form.append("file", file);
          const res = await api.post("/api/uploads", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          const path = res.data?.filePath || res.data?.path;
          if (path) {
            uploaded.push({ name: file.name, path });
          } else {
            toast.error(`Upload failed for ${file.name}`);
          }
        }
        if (uploaded.length) {
          const seen = new Set(filesRef.current.map((f) => f.path));
          const merged = [...filesRef.current];
          for (const f of uploaded) {
            if (seen.has(f.path)) continue;
            seen.add(f.path);
            merged.push(f);
          }
          onChange(merged);
          toast.success(uploaded.length === 1 ? "File uploaded" : `${uploaded.length} files uploaded`);
        }
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Upload failed.";
        toast.error(msg);
      } finally {
        uploadingRef.current = false;
        setUploading(false);
      }
    },
    [onChange]
  );

  const { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop } = useFileDropzone(upload);

  return (
    <div>
      {!readOnly && (
        <div
          role="button"
          tabIndex={0}
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-6 text-center transition-colors ${
            compact ? "py-5 text-[12px]" : "py-10"
          } ${
            dragOver ? "border-[#A00000] bg-[#FDF2F2]" : "border-gray-200 bg-gray-50/50 hover:bg-gray-50"
          }`}
        >
          {!compact && (
            <div className="w-12 h-12 mx-auto rounded-full bg-white shadow flex items-center justify-center text-gray-400 mb-3 pointer-events-none">
              <UploadCloud size={20} />
            </div>
          )}
          <p className={`${compact ? "text-[12px] text-gray-500 m-0" : "text-sm text-gray-600"} pointer-events-none`}>
            {uploading ? (
              "Uploading…"
            ) : compact ? (
              <>
                Drag &amp; drop files here or <span className="text-[#A00000] font-semibold">browse</span>
                <br />
                PDF · DOC · PNG · DOCX
              </>
            ) : (
              "Drag & Drop files here"
            )}
          </p>
          {!compact && (
            <>
              <p className="text-xs text-gray-400 mt-1 pointer-events-none">
                or <span className="text-[#A00000] font-medium">browse files</span> from computer
              </p>
              <div className="flex items-center justify-center gap-2 mt-3 text-[10px] font-medium text-gray-400 pointer-events-none">
                {["PDF", "DOC", "PNG", "DOCX"].map((t) => (
                  <span key={t} className="border border-gray-200 rounded px-2 py-0.5">
                    {t}
                  </span>
                ))}
              </div>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) upload(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {files.length > 0 && (
        <div className={compact ? "mt-2 space-y-2" : "mt-4 space-y-2"}>
          {files.map((f, i) => (
            <div
              key={i}
              role="button"
              tabIndex={0}
              onClick={() => openUploadedFile(f.path)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openUploadedFile(f.path);
                }
              }}
              title={`Open ${f.name || fileName(f.path)}`}
              className={
                compact
                  ? "group flex items-center gap-2 text-[11.5px] p-2 border border-[#e6e4e2] rounded-lg bg-[#fafafa] cursor-pointer hover:border-[#A00000]/30 hover:bg-white"
                  : "group flex items-center justify-between bg-white border border-gray-100 rounded-lg px-3 py-2.5 cursor-pointer hover:border-[#A00000]/30 hover:bg-gray-50/50"
              }
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 pointer-events-none">
                <AttachmentPreview
                  path={f.path}
                  name={f.name || fileName(f.path)}
                  className="min-w-0 flex-1 w-full group-hover:[&_.attachment-label]:text-[#A00000] group-hover:[&_.attachment-label]:underline"
                  thumbnailClassName="h-9 w-9"
                  popupClassName="left-0"
                  showHoverPreview={false}
                  interactive={false}
                />
                <span className="text-[11px] text-emerald-600 shrink-0">● Ready</span>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange(files.filter((_, idx) => idx !== i));
                  }}
                  className="text-gray-400 hover:text-red-600 p-1"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
