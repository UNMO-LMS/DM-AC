import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useRef } from "react";
import { UploadCloud, CheckCircle2, X } from "lucide-react";
import toast from "react-hot-toast";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { useFileDropzone } from "../../hooks/useFileDropzone";
import { documentAlreadyAttached } from "../../lib/lineDocuments";
import {
  TRANSACTION_ATTACHMENT_ACCEPT,
  TRANSACTION_ATTACHMENT_TYPE_CHIPS,
} from "../../lib/transactionAttachmentTypes";

export interface AttachedFile {
  file: any;
  preview: string;
  status: "ready" | "uploading" | "error" | "uploaded";
  path?: string;
}

interface FileUploadProps {
  files: AttachedFile[];
  onFilesSelect: (files: AttachedFile[]) => void;
  onFileRemove: (index: number) => void;
  /** Thumbnail hover preview (quotation / sales order style). */
  previewOnHover?: boolean;
  /** Defaults to quotation/SO attachment types (PDF, Office, CSV, images). */
  accept?: string;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  files,
  onFilesSelect,
  onFileRemove,
  previewOnHover = false,
  accept = TRANSACTION_ATTACHMENT_ACCEPT,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (fileList: FileList | File[]) => {
    const existingForDup = files.map((f) => ({
      name: f.file?.name || f.path,
      path: f.path || f.preview,
    }));
    const accepted: File[] = [];
    let duplicateCount = 0;
    for (const file of Array.from(fileList)) {
      if (documentAlreadyAttached(existingForDup, file.name)) {
        duplicateCount += 1;
        continue;
      }
      existingForDup.push({ name: file.name, path: file.name });
      accepted.push(file);
    }
    if (duplicateCount > 0) {
      toast.error("The same file already exists.");
    }
    if (!accepted.length) return;
    const selectedFiles = accepted.map((file: File) => ({
      file,
      preview: URL.createObjectURL(file),
      status: "ready" as const,
    }));
    onFilesSelect(selectedFiles);
  };

  const { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop } = useFileDropzone(handleFiles);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) handleFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="w-full">
      <div
        role="button"
        tabIndex={0}
        className={`border-2 border-dashed rounded-xl bg-[#F8FAFC] p-10 flex flex-col items-center justify-center cursor-pointer transition-colors ${
          dragOver ? "border-[#A00000] bg-[#FDF2F2]" : "border-gray-200 hover:bg-gray-50"
        }`}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
      >
        <div className="w-14 h-14 bg-[#E2E8F0] rounded-full flex items-center justify-center mb-4 pointer-events-none">
          <UploadCloud className="w-6 h-6 text-slate-600" />
        </div>
        <h4 className="text-[15px] font-bold text-gray-900 mb-1 pointer-events-none">Drag & Drop files here</h4>
        <p className="text-[13px] text-gray-500 mb-6 pointer-events-none">
          or <span className="text-[#A00000] font-medium">browse files</span> from computer
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 pointer-events-none">
          {TRANSACTION_ATTACHMENT_TYPE_CHIPS.map((t) => (
            <span
              key={t}
              className="px-3 py-1 bg-white border border-gray-200 rounded-lg text-[11px] font-medium text-gray-500"
            >
              .{t}
            </span>
          ))}
        </div>
      </div>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        className="hidden"
        multiple
        accept={accept}
      />

      {files.length > 0 && (
        <div className="mt-6 flex flex-col gap-3">
          {files.map((f, i) => (
            <div key={i} className="flex items-center justify-between p-4 bg-gray-50 border border-gray-100 rounded-xl">
              <div className="flex items-center gap-4">
                <div className="shrink-0">
                  <AttachmentPreview
                    path={f.preview}
                    name={f.file.name}
                    className="w-12 h-12"
                    thumbnailClassName="h-12 w-12 rounded-lg"
                    popupClassName="left-0"
                    showName={false}
                    showHoverPreview={previewOnHover}
                    popupZoom={previewOnHover}
                    compact
                  />
                </div>
                <div>
                  <div
                    className="text-[14px] font-semibold text-gray-900 truncate max-w-[300px] hover:text-[#A00000] cursor-pointer"
                    onClick={() => openAttachmentWindow(f.preview, f.file.name)}
                  >
                    {f.file.name}
                  </div>
                  <div className="text-[12px] text-gray-500">
                    {f.file.size > 0 ? (f.file.size / (1024 * 1024)).toFixed(1) + "MB - " : ""}
                    {f.status === "uploaded" ? "Uploaded" : "Ready to upload"}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div
                  className={`flex items-center gap-1.5 text-sm font-bold px-3 py-1 rounded-full ${
                    f.status === "uploaded" ? "text-gray-600 bg-gray-200" : "text-[#059669] bg-[#EAF5F0]"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" /> {f.status === "uploaded" ? "Uploaded" : "Ready"}
                </div>
                <button
                  type="button"
                  onClick={() => onFileRemove(i)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
