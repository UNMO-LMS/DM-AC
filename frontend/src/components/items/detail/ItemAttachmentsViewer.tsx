import React, { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Star,
  Trash2,
  UploadCloud,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button, ConfigProvider, Popconfirm, Space, Spin, Tag } from "antd";
import { PdfBlobViewer } from "../../shared/PdfBlobViewer";
import { AuthenticatedImagePreview } from "../../shared/AuthenticatedImagePreview";
import { AuthenticatedThumb } from "../../shared/AuthenticatedThumb";
import { PdfThumbnail } from "../../shared/PdfThumbnail";
import { SpreadsheetPreview } from "../../shared/SpreadsheetPreview";
import { useFileDropzone } from "../../../hooks/useFileDropzone";
import { fetchAuthenticatedBlobUrl } from "../../../lib/fetchAuthenticatedBlob";
import {
  catalogFileLooksLikePdf,
  isImagePathNormalized,
  normalizeUploadPath,
  uploadPathsEqual,
} from "../../../lib/itemDetailUtils";
import {
  TRANSACTION_ATTACHMENT_ACCEPT,
  TRANSACTION_ATTACHMENT_TYPES_LABEL,
} from "../../../lib/transactionAttachmentTypes";
import type { QuotationFile } from "../../../pages/quotations/QuotationDocuments";

interface Props {
  files: QuotationFile[];
  onChange: (files: QuotationFile[]) => void;
  onUpload: (files: FileList | File[]) => void;
  uploading: boolean;
  readOnly?: boolean;
  currentCoverImage?: string | null;
  onSetCoverImage?: (path: string) => void;
  /** Hide the remove button for files that are linked from elsewhere. */
  canRemove?: (file: QuotationFile) => boolean;
  /** Extra details shown under the preview for the selected file. */
  renderCaption?: (file: QuotationFile) => React.ReactNode;
}

/** Stored names look like 1797416417330-108302198-Report.pdf; show only the real name. */
const displayName = (f: QuotationFile) =>
  (f.name || f.path.split("/").pop() || f.path).replace(/^(\d{10,}-\d+-)+/, "");

const kindOf = (f: QuotationFile) => {
  if (isImagePathNormalized(f.path)) return "image";
  if (catalogFileLooksLikePdf(f.path, f.name)) return "pdf";
  if (/\.(xlsx|xlsm|csv)$/i.test(f.name || f.path)) return "sheet";
  return "other";
};

const extensionOf = (f: QuotationFile) => {
  const name = displayName(f);
  return name.includes(".") ? name.split(".").pop()!.toUpperCase() : "FILE";
};

const FileIcon: React.FC<{ file: QuotationFile; className: string }> = ({ file, className }) =>
  /^(XLS|XLSX|CSV)$/.test(extensionOf(file)) ? (
    <FileSpreadsheet className={`${className} text-emerald-600`} />
  ) : (
    <FileText className={`${className} text-[#a1a1aa]`} />
  );

export const ItemAttachmentsViewer: React.FC<Props> = ({
  files,
  onChange,
  onUpload,
  uploading,
  readOnly = false,
  currentCoverImage,
  onSetCoverImage,
  canRemove,
  renderCaption,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop } = useFileDropzone((list) => {
    if (!readOnly) onUpload(list);
  });

  const isCover = (f: QuotationFile) =>
    Boolean(
      currentCoverImage && isImagePathNormalized(f.path) && uploadPathsEqual(f.path, currentCoverImage)
    );

  // Selected file, else the cover photo, else the first file.
  const found = files.findIndex((f) => f.path === selectedPath);
  const activeIndex = found >= 0 ? found : Math.max(0, files.findIndex(isCover));
  const active: QuotationFile | undefined = files[activeIndex];
  const kind = active ? kindOf(active) : "other";
  const url = active ? normalizeUploadPath(active.path) || active.path : "";

  const select = (index: number) => {
    const next = files[(index + files.length) % files.length];
    if (!next) return;
    setSelectedPath(next.path);
    setZoom(1);
  };

  const browse = () => {
    if (!uploading) inputRef.current?.click();
  };

  const download = async () => {
    if (!active) return;
    try {
      const { objectUrl, revoke } = await fetchAuthenticatedBlobUrl(url);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = displayName(active);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(revoke, 1000);
    } catch {
      toast.error("Could not download the file");
    }
  };

  const removeActive = () => {
    if (!active) return;
    const next = files.filter((_, i) => i !== activeIndex);
    setSelectedPath(next[Math.min(activeIndex, next.length - 1)]?.path ?? null);
    setZoom(1);
    onChange(next);
  };

  const zoomBy = (step: number) =>
    setZoom((z) => Math.min(3, Math.max(0.5, Math.round((z + step) * 100) / 100)));

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#a00000" } }}>
      <div
        className="relative p-4"
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={TRANSACTION_ATTACHMENT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) onUpload(e.target.files);
            e.target.value = "";
          }}
        />

        {dragOver && !readOnly && (
          <div className="absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#A00000] bg-[#FDF2F2]/95 text-[#A00000] pointer-events-none">
            <UploadCloud size={28} />
            <span className="text-sm font-semibold">Drop files to upload</span>
          </div>
        )}

        {!active ? (
          <button
            type="button"
            onClick={browse}
            disabled={readOnly || uploading}
            className="flex min-h-[330px] w-full flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#e2e4e8] bg-[#f3f5f7] px-6 text-center enabled:hover:border-[#A00000]"
          >
            {uploading ? <Spin /> : <UploadCloud size={32} className="text-[#A00000]" />}
            <span className="text-sm font-semibold text-[#1c1c1e]">
              {uploading ? "Uploading..." : readOnly ? "No attachments yet" : "Drag & drop files here, or click to browse"}
            </span>
            {!readOnly && (
              <span className="text-xs text-[#85888d]">{TRANSACTION_ATTACHMENT_TYPES_LABEL}</span>
            )}
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {kind !== "other" && (
                <Space.Compact>
                  <Button htmlType="button" title="Zoom out" icon={<ZoomOut className="w-4 h-4" />} onClick={() => zoomBy(-0.25)} />
                  <Button htmlType="button" title="Reset zoom" onClick={() => setZoom(1)}>
                    {Math.round(zoom * 100)}%
                  </Button>
                  <Button htmlType="button" title="Zoom in" icon={<ZoomIn className="w-4 h-4" />} onClick={() => zoomBy(0.25)} />
                </Space.Compact>
              )}
              {isCover(active) ? (
                <Tag color="gold" className="!m-0 !inline-flex items-center gap-1 !px-3 !py-1">
                  <Star className="w-3 h-3 fill-current" /> Cover image
                </Tag>
              ) : kind === "image" && onSetCoverImage && !readOnly ? (
                <Button htmlType="button" icon={<Star className="w-3.5 h-3.5" />} onClick={() => onSetCoverImage(active.path)}>
                  Set as Cover
                </Button>
              ) : null}
              {!readOnly && (
                <>
                  {(!canRemove || canRemove(active)) && (
                  <Popconfirm
                    title="Remove this file?"
                    description={displayName(active)}
                    okText="Remove"
                    onConfirm={removeActive}
                  >
                    <Button htmlType="button" danger title="Remove file" icon={<Trash2 className="w-4 h-4" />} />
                  </Popconfirm>
                  )}
                  <Button
                    htmlType="button"
                    type="primary"
                    loading={uploading}
                    icon={<Plus className="w-4 h-4" />}
                    onClick={browse}
                  >
                    Add files
                  </Button>
                </>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {/* Preview */}
              <div className="flex h-[480px] min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#e5e7eb] bg-[#e9eaee]">
                <div className="min-h-0 flex-1">
                  {kind === "pdf" ? (
                    <PdfBlobViewer key={url} url={url} title={displayName(active)} zoom={zoom} onZoomChange={setZoom} className="h-full" />
                  ) : kind === "sheet" ? (
                    <SpreadsheetPreview key={url} url={url} isCsv={extensionOf(active) === "CSV"} zoom={zoom} />
                  ) : kind === "image" ? (
                    <AuthenticatedImagePreview key={url} url={url} title={displayName(active)} zoom={zoom} onZoomChange={setZoom} className="h-full" />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                      <FileIcon file={active} className="w-14 h-14" />
                      <p className="m-0 max-w-full break-all font-semibold text-[#1c1c1e]">{displayName(active)}</p>
                      <p className="m-0 text-xs text-[#85888d]">{extensionOf(active)} files cannot be previewed here</p>
                      <Button htmlType="button" type="primary" icon={<Download className="w-4 h-4" />} onClick={() => void download()}>
                        Download
                      </Button>
                    </div>
                  )}
                </div>
                {/* Black footer bar */}
                <div className="flex min-h-[36px] flex-none items-center gap-2 bg-black px-3 text-white">
                  <span className="min-w-0 flex-1 truncate text-xs" title={displayName(active)}>
                    {displayName(active)}
                  </span>
                  <div className="flex flex-none items-center gap-2 text-xs tabular-nums">
                    <button type="button" title="Previous file" aria-label="Previous file" disabled={files.length < 2} onClick={() => select(activeIndex - 1)} className="rounded p-1 hover:bg-white/15 disabled:opacity-40">
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span>{activeIndex + 1} / {files.length}</span>
                    <button type="button" title="Next file" aria-label="Next file" disabled={files.length < 2} onClick={() => select(activeIndex + 1)} className="rounded p-1 hover:bg-white/15 disabled:opacity-40">
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-1 justify-end">
                    <button type="button" title="Download" aria-label="Download" onClick={() => void download()} className="rounded-md bg-[#555b63] px-2 py-1 hover:bg-[#6a717a]">
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Thumbnail rail */}
              <div className="flex shrink-0 gap-3 overflow-x-auto custom-scrollbar sm:h-[480px] sm:w-[128px] sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto">
                {files.map((f, i) => {
                  const fileKind = kindOf(f);
                  const fileUrl = normalizeUploadPath(f.path) || f.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      title={displayName(f)}
                      onClick={() => select(i)}
                      className={`relative aspect-[4/3] w-[104px] shrink-0 overflow-hidden rounded-lg border sm:w-full ${
                        i === activeIndex
                          ? "border-[#A00000] bg-[#fff1f0]"
                          : "border-[#f0f0f0] bg-white hover:border-[#d9d9d9]"
                      }`}
                    >
                      {fileKind === "pdf" ? (
                        <PdfThumbnail url={fileUrl} />
                      ) : fileKind === "image" ? (
                        <AuthenticatedThumb url={fileUrl} alt={displayName(f)} />
                      ) : (
                        <span className="flex h-full w-full flex-col items-center justify-center gap-1">
                          <FileIcon file={f} className="w-6 h-6" />
                          <span className="text-[10px] font-semibold text-[#85888d]">{extensionOf(f)}</span>
                        </span>
                      )}
                      {isCover(f) && (
                        <span className="absolute right-1 top-1 rounded bg-[#A00000] p-0.5 text-white">
                          <Star className="w-2.5 h-2.5 fill-current" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {renderCaption?.(active)}
          </div>
        )}
      </div>
    </ConfigProvider>
  );
};
