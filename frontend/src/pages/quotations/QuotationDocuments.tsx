import { openAttachmentWindow } from "../../lib/openAttachmentWindow";
import React, { useCallback, useRef, useState } from "react";
import { UploadCloud, X, Star } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { cadService } from "../../api/cadService";
import { isStepFile, validateStepFile } from "../../lib/cadUtils";
import { AttachmentPreview } from "../../components/shared/AttachmentPreview";
import {
  catalogFileLooksLikePdf,
  isImagePathNormalized,
  isPdfPathNormalized,
  normalizeUploadPath,
  uploadPathsEqual,
} from "../../lib/itemDetailUtils";
import { ItemAttachmentsViewer } from "../../components/items/detail/ItemAttachmentsViewer";
import { useFileDropzone } from "../../hooks/useFileDropzone";
import {
  TRANSACTION_ATTACHMENT_ACCEPT,
  TRANSACTION_ATTACHMENT_TYPE_CHIPS,
  TRANSACTION_ATTACHMENT_TYPES_LABEL,
} from "../../lib/transactionAttachmentTypes";
import { documentAlreadyAttached, documentNameKey } from "../../lib/lineDocuments";

export interface QuotationFile {
  name: string;
  path: string;
}

interface Props {
  files: QuotationFile[];
  onChange: (files: QuotationFile[]) => void;
  readOnly?: boolean;
  compact?: boolean;
  entityType?: string;
  /** When set, STEP/STP files are uploaded to 3D Models instead of documents */
  itemId?: number | string | null;
  onCadUploaded?: () => void;
  currentCoverImage?: string | null;
  onSetCoverImage?: (path: string) => void;
  /** Show per-file “Set as Cover” control. */
  showSetAsCoverButton?: boolean;
  /** Whether to show the Cover Image badge and amber highlight. Defaults to true. */
  showCoverBadge?: boolean;
  /** Same thumbnail popup used on line-item images. */
  previewOnHover?: boolean;
  /** Inventory 2 detail — upload icon in #F4D5D5 circle, icon #A00000 */
  uploadVariant?: "default" | "inventory-v2";
  /** "viewer" = large preview with thumbnail rail, like Job attachments. */
  layout?: "list" | "viewer";
}

const fileName = (path: string) => path.split("/").pop() || path;

const openUploadedFile = (path: string) => {
  const url = normalizeUploadPath(path);
  if (!url) return;
  openAttachmentWindow(url, path.split("/").pop() || "Attachment");
};

const normalizePath = (p: string) => p.trim().replace(/\\/g, "/");

const mergeUniqueFiles = (existing: QuotationFile[], incoming: QuotationFile[]): QuotationFile[] => {
  const seenPaths = new Set(existing.map((f) => normalizePath(f.path)));
  const seenNames = new Set(existing.map((f) => documentNameKey(f.name || f.path)).filter(Boolean));
  const merged = [...existing];
  for (const f of incoming) {
    const key = normalizePath(f.path);
    const nameKey = documentNameKey(f.name || f.path);
    if (!key || seenPaths.has(key) || (nameKey && seenNames.has(nameKey))) continue;
    seenPaths.add(key);
    if (nameKey) seenNames.add(nameKey);
    merged.push(f);
  }
  return merged;
};

export const QuotationDocuments: React.FC<Props> = ({
  files,
  onChange,
  readOnly = false,
  compact = false,
  entityType = "Quotation",
  itemId = null,
  onCadUploaded,
  currentCoverImage,
  onSetCoverImage,
  showSetAsCoverButton = true,
  showCoverBadge = true,
  previewOnHover = false,
  uploadVariant = "default",
  layout = "list",
}) => {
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

      const accepted: File[] = [];
      const pendingNames = new Set(
        filesRef.current.map((f) => documentNameKey(f.name || f.path)).filter(Boolean)
      );
      let duplicateCount = 0;
      for (const file of arr) {
        const key = documentNameKey(file.name);
        if (key && (pendingNames.has(key) || documentAlreadyAttached(filesRef.current, file.name))) {
          duplicateCount += 1;
          continue;
        }
        if (key) pendingNames.add(key);
        accepted.push(file);
      }
      if (duplicateCount > 0) {
        toast.error("The same file already exists.");
      }
      if (!accepted.length) return;

      uploadingRef.current = true;
      setUploading(true);
      try {
        const uploaded: QuotationFile[] = [];
        let cadCount = 0;
        for (const file of accepted) {
          if (isStepFile(file)) {
            if (!itemId) {
              toast.error(`Save the item first to upload STEP file "${file.name}" to 3D Models.`);
              continue;
            }
            const err = validateStepFile(file);
            if (err) {
              toast.error(err);
              continue;
            }
            await cadService.uploadItemModel(itemId, file);
            cadCount += 1;
            continue;
          }

          const form = new FormData();
          form.append("entityType", entityType);
          if (itemId) form.append("item_id", String(itemId));
          form.append("file", file);
          const res = await api.post("/api/uploads", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          if (res.data?.routed === "cad") {
            cadCount += 1;
            continue;
          }
          const path = res.data?.filePath || res.data?.path;
          if (path) {
            uploaded.push({ name: file.name, path });
          } else {
            toast.error(`Upload failed for ${file.name}`);
          }
        }
        if (uploaded.length) {
          onChange(mergeUniqueFiles(filesRef.current, uploaded));
          if (showCoverBadge && onSetCoverImage && !currentCoverImage) {
            const firstPhoto = uploaded.find((f) => isImagePathNormalized(f.path));
            if (firstPhoto) onSetCoverImage(firstPhoto.path);
          }
          toast.success(uploaded.length === 1 ? "File uploaded" : `${uploaded.length} files uploaded`);
        }
        if (cadCount > 0) {
          toast.success(
            cadCount === 1
              ? "STEP file saved to 3D Models — opening that tab"
              : `${cadCount} STEP files saved to 3D Models — opening that tab`
          );
          onCadUploaded?.();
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
    [entityType, itemId, onCadUploaded, onChange, onSetCoverImage, currentCoverImage, showCoverBadge]
  );

  const { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop } = useFileDropzone(upload);

  if (layout === "viewer") {
    return (
      <ItemAttachmentsViewer
        files={files}
        onChange={onChange}
        onUpload={upload}
        uploading={uploading}
        readOnly={readOnly}
        currentCoverImage={showCoverBadge ? currentCoverImage : undefined}
        onSetCoverImage={showSetAsCoverButton ? onSetCoverImage : undefined}
      />
    );
  }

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
          onClick={() => {
            if (uploadingRef.current) return;
            inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (uploadingRef.current) return;
              inputRef.current?.click();
            }
          }}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-6 text-center transition-colors ${compact ? "py-5 text-[12px]" : "py-10"
            } ${dragOver ? "border-[#A00000] bg-[#FDF2F2]" : "border-gray-200 bg-gray-50/50 hover:bg-gray-50"
            }`}
        >
          {!compact && (
            <div
              className={`mx-auto mb-3 flex items-center justify-center rounded-full pointer-events-none ${
                uploadVariant === "inventory-v2"
                  ? "w-10 h-10 bg-[#F4D5D5] text-[#A00000]"
                  : "w-12 h-12 bg-white text-gray-400 shadow"
              }`}
            >
              <UploadCloud size={uploadVariant === "inventory-v2" ? 22 : 20} strokeWidth={2} />
            </div>
          )}
          <p className={`${compact ? "text-[12px] text-gray-500 m-0" : "text-sm text-gray-600"} pointer-events-none`}>
            {uploading ? (
              "Uploading…"
            ) : compact ? (
              <>
                Drag &amp; drop files here or <span className="text-[#A00000] font-semibold">browse</span>
                <br />
                {TRANSACTION_ATTACHMENT_TYPES_LABEL}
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
                {TRANSACTION_ATTACHMENT_TYPE_CHIPS.map((t) => (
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
            accept={TRANSACTION_ATTACHMENT_ACCEPT}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) upload(e.target.files);
              e.target.value = "";
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {files.length > 0 && (
        <div className={compact ? "mt-2 space-y-2" : "mt-4 space-y-2"}>
          {files.map((f, i) => {
            const isCover = Boolean(showCoverBadge && currentCoverImage && uploadPathsEqual(f.path, currentCoverImage));

            return (
              <div
                key={`${normalizePath(f.path)}-${i}`}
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
                    ? `group flex min-w-0 items-center gap-2 overflow-hidden text-[11.5px] p-2 border rounded-lg transition-all cursor-pointer hover:border-[#A00000]/30 hover:bg-white ${isCover ? "border-amber-300 bg-amber-50/50" : "border-[#e6e4e2] bg-[#fafafa]"
                    }`
                    : `group flex min-w-0 items-center justify-between overflow-hidden border rounded-lg px-3 py-2.5 transition-all cursor-pointer hover:border-[#A00000]/30 hover:bg-gray-50/50 ${isCover ? "border-amber-300 bg-amber-50/50" : "bg-white border-gray-100"
                    }`
                }
              >
                <div className="flex items-center gap-3 min-w-0 flex-1 pointer-events-none">
                  <AttachmentPreview
                    path={f.path}
                    name={f.name || fileName(f.path)}
                    treatAsPdf={
                      catalogFileLooksLikePdf(f.path, f.name || fileName(f.path)) &&
                      !isPdfPathNormalized(f.path)
                    }
                    className="pointer-events-auto !flex min-w-0 max-w-full flex-1 overflow-hidden group-hover:[&_.attachment-label]:text-[#A00000] group-hover:[&_.attachment-label]:underline"
                    thumbnailClassName={compact ? "h-8 w-8" : "h-14 w-14"}
                    compact={compact}
                    popupClassName={compact ? "left-0" : ""}
                    showHoverPreview={previewOnHover}
                    popupZoom={previewOnHover}
                    interactive={false}
                  />
                  <span className="text-[11px] text-emerald-600 font-medium shrink-0">● Ready</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isCover ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold shadow-2xs">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                      Cover Image
                    </span>
                  ) : showCoverBadge && showSetAsCoverButton && onSetCoverImage && !readOnly ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetCoverImage(f.path);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white hover:bg-amber-50 text-gray-700 hover:text-amber-800 border border-gray-200 hover:border-amber-300 text-[11px] font-semibold shadow-2xs transition-all"
                      title="Set this attachment as the main item cover image"
                    >
                      <Star className="w-3 h-3 text-gray-400" />
                      Set as Cover
                    </button>
                  ) : null}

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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
