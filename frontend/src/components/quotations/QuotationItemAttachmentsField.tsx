import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, FileText, Loader2, Paperclip, Plus } from "lucide-react";
import { Tooltip, Typography } from "antd";
import { AnimatedTrash } from "../ui/animated-icons/AnimatedTrash";
import type { LineDocumentFile } from "../../lib/lineDocuments";
import { isImagePathNormalized, isPdfPathNormalized, normalizeUploadPath } from "../../lib/itemDetailUtils";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { blockDuplicateFiles } from "../../lib/attachmentGuard";
import { PdfBlobViewer } from "../shared/PdfBlobViewer";
import { AuthenticatedImagePreview } from "../shared/AuthenticatedImagePreview";
import { ProgressBar } from "../ui/progress-bar";

/** Upload progress shown above the dropzone (percent = null -> indeterminate "Uploading"). */
export type UploadProgressInfo = {
  name: string;
  percent: number | null;
  index: number;
  total: number;
};

type Props = {
  files: LineDocumentFile[];
  uploading?: boolean;
  onUpload: (fileList: FileList | File[]) => void | Promise<void>;
  onRemove: (index: number) => void;
  readOnly?: boolean;
  /** When true, label shows Optional (temporary items, etc.). */
  optional?: boolean;
  required?: boolean;
  hasError?: boolean;
  errorMessage?: string;
  /** Optional: when set while `uploading`, a progress bar is shown. */
  uploadProgress?: UploadProgressInfo | null;
};

export const QuotationItemAttachmentsField: React.FC<Props> = ({
  files,
  uploading = false,
  onUpload,
  onRemove,
  readOnly = false,
  optional = false,
  required = false,
  hasError = false,
  errorMessage,
  uploadProgress = null,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [previewZoom, setPreviewZoom] = useState(1);
  const prevFilesLenRef = useRef(0);

  useEffect(() => {
    if (files.length === 0) {
      setSelectedIdx(null);
      prevFilesLenRef.current = 0;
      return;
    }
    setSelectedIdx((prev) => {
      if (prev != null && prev >= files.length) return files.length - 1;
      // Auto-open preview only when a file is newly added (not when user closed it).
      if (files.length > prevFilesLenRef.current) return files.length - 1;
      return prev;
    });
    prevFilesLenRef.current = files.length;
  }, [files.length]);

  useEffect(() => {
    setPreviewZoom(1);
  }, [selectedIdx]);

  const selected = selectedIdx != null ? files[selectedIdx] : null;
  const selectedPath = useMemo(
    () => (selected ? normalizeUploadPath(selected.path) : null),
    [selected]
  );
  const selectedIsImage =
    selectedPath &&
    (isImagePathNormalized(selectedPath) ||
      (selected?.name ? /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(selected.name) : false));
  const selectedIsPdf =
    selectedPath &&
    (isPdfPathNormalized(selectedPath) ||
      isPdfPathNormalized(selected?.name) ||
      /\.pdf$/i.test(selected?.name || ""));

  const addFiles = (fileList: FileList) => {
    // Upload chal raha ho to naya drop ignore karo, warna same file do baar lag sakti hai
    if (readOnly || uploading) return;
    const fresh = blockDuplicateFiles(Array.from(fileList), files); // dup-block-104
    if (fresh.length) void onUpload(fresh);
  };

  const pickFiles = () => {
    if (readOnly || uploading) return;
    fileInputRef.current?.click();
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  return (
    <div
      className="q-item-attachments"
      onDragOver={(e) => {
        if (readOnly) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={readOnly ? undefined : onDrop}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="q-item-attachments__label !mb-0">
          Item Attachments
          {required ? <span className="text-red-500 font-bold ml-1">*</span> : null}
          {optional ? (
            <span className="q-item-attachments__optional"> (Optional)</span>
          ) : null}
        </span>
        {required && files.length === 0 && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
            Required
          </span>
        )}
      </div>

      {uploading && uploadProgress ? (
        <ProgressBar
          className="mb-3"
          value={uploadProgress.percent}
          label={
            uploadProgress.total > 1
              ? `${uploadProgress.name} (${uploadProgress.index}/${uploadProgress.total})`
              : uploadProgress.name
          }
          pendingLabel="Uploading"
          completeLabel="Upload complete"
        />
      ) : null}

      {files.length === 0 ? (
        readOnly ? (
          <div className="q-item-attachments__dropzone opacity-60 cursor-default select-none">
            <Paperclip className="q-item-attachments__dropzone-icon" strokeWidth={1.75} />
            <span className="text-gray-400">No attachments</span>
          </div>
        ) : (
        <>
          <button
            type="button"
            onClick={pickFiles}
            className={`q-item-attachments__dropzone ${
              hasError ? "!border-rose-400 !bg-rose-50/40" : ""
            } ${
              isDragging ? "q-item-attachments__dropzone--active" : ""
            }`}
          >
            {uploading ? (
              <span className="q-item-attachments__dropzone-state">
                <Loader2 className="w-4 h-4 animate-spin text-[#8B0000]" />
                Uploading…
              </span>
            ) : (
              <>
                <Paperclip className={`q-item-attachments__dropzone-icon ${hasError ? "!text-rose-500" : ""}`} strokeWidth={1.75} />
                <span className={hasError ? "text-rose-700 font-medium" : ""}>
                  {hasError ? "File attachment is required — click to browse or drop here" : "Drop files here or click to browse"}
                </span>
              </>
            )}
          </button>
          {errorMessage && (
            <p className="text-[11px] text-rose-600 font-medium mt-1">
              {errorMessage}
            </p>
          )}
        </>
        )
      ) : (
        <>
          <div className="q-item-attachments__strip" role="list">
            {files.map((f, idx) => {
              const active = idx === selectedIdx;
              return (
                <div key={`${f.path}-${idx}`} role="listitem" className="q-item-attachments__card">
                  <button
                    type="button"
                    className={`q-item-attachments__card-select ${
                      active ? "q-item-attachments__card-select--active" : ""
                    }`}
                    onClick={() =>
                      setSelectedIdx((cur) => (cur === idx ? null : idx))
                    }
                    title={f.name}
                    aria-pressed={active}
                  >
                    <div className="q-item-attachments__card-thumb">
                      <AttachmentPreview
                        path={f.path}
                        name={f.name}
                        showName={false}
                        compact
                        showHoverPreview={false}
                        interactive={false}
                        thumbnailClassName="q-item-attachments__thumb-inner"
                      />
                    </div>
                    <span className="q-item-attachments__card-name">{f.name}</span>
                  </button>
                  {!readOnly ? (
                    <button
                      type="button"
                      className="q-item-attachments__card-remove"
                      onClick={() => onRemove(idx)}
                      aria-label={`Remove ${f.name}`}
                    >
                      <AnimatedTrash size={12} />
                    </button>
                  ) : null}
                </div>
              );
            })}
            {!readOnly ? (
              <button
                type="button"
                className="q-item-attachments__card q-item-attachments__card--add"
                onClick={pickFiles}
                disabled={uploading}
                aria-label="Add attachment"
              >
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#8B0000]" />
                ) : (
                  <Plus className="w-5 h-5 text-gray-400" />
                )}
                <span className="q-item-attachments__card-name">Add file</span>
              </button>
            ) : null}
          </div>

          {selected && selectedPath ? (
            <div className="q-item-attachments__preview">
              <div className="q-item-attachments__preview-toolbar">
                <span className="q-item-attachments__preview-title" title={selected.name}>
                  {selected.name}
                </span>
                {selectedIsPdf ? (
                  <Tooltip title="PDF preview zoom - scroll over the preview to zoom in or out">
                    <Typography.Text type="secondary" className="q-item-attachments__preview-zoom">
                      Zoom {Math.round(previewZoom * 100)}%
                    </Typography.Text>
                  </Tooltip>
                ) : null}
                <button
                  type="button"
                  onClick={() => openAttachmentWindow(selectedPath, selected.name)}
                  className="q-item-attachments__preview-open"
                >
                  View
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <div className="q-item-attachments__preview-body">
                {selectedIsPdf ? (
                  <PdfBlobViewer
                    url={selectedPath}
                    title={selected.name}
                    className="q-item-attachments__preview-pdf"
                    zoom={previewZoom}
                    onZoomChange={setPreviewZoom}
                    wheelZoom
                  />
                ) : selectedIsImage ? (
                  <AuthenticatedImagePreview
                    url={selectedPath}
                    title={selected.name}
                    className="q-item-attachments__preview-img"
                  />
                ) : (
                  <div className="q-item-attachments__preview-fallback">
                    <FileText className="w-8 h-8 text-gray-300" />
                    <p>Preview not available for this file type.</p>
                    <button
                      type="button"
                      onClick={() => openAttachmentWindow(selectedPath, selected.name)}
                      className="text-[#8B0000] hover:underline text-[10px]"
                    >
                      Download / open file
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
};
