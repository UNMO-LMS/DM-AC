import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { blockDuplicateFiles } from "../../lib/attachmentGuard";
import type { LineDocumentFile } from "../../lib/lineDocuments";
import { QuotationItemAttachmentsField, type UploadProgressInfo } from "./QuotationItemAttachmentsField";

export interface QuotationFileItem {
  id?: number;
  name: string;
  original_name?: string;
  path?: string;
  size?: number;
}

interface Props {
  files: QuotationFileItem[];
  readOnly?: boolean;
  defaultCollapsed?: boolean;
  fieldErrors?: Record<string, string>;
  emphasizeMissing?: boolean;
  uploadEntityType?: string;
  onFilesChange: (files: QuotationFileItem[]) => void;
  required?: boolean;
}

function toLineFiles(files: QuotationFileItem[]): LineDocumentFile[] {
  return files
    .map((f) => ({
      name: f.original_name || f.name,
      path: f.path || "",
    }))
    .filter((f) => f.path);
}

export const QuotationFileAttachmentsCard: React.FC<Props> = ({
  files,
  readOnly = false,
  defaultCollapsed = true,
  fieldErrors = {},
  emphasizeMissing = false,
  uploadEntityType = "Quotation",
  onFilesChange,
  required = false,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  // auto-open-filled:begin (change1) - reload par files hon to card khud open
  const autoOpenedRef = React.useRef(false);
  const hasAnyValue = Array.isArray(files) && files.length > 0;
  React.useEffect(() => {
    if (hasAnyValue && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setCollapsed(false);
    }
  }, [hasAnyValue]);
  // auto-open-filled:end
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
  const hasMissing = Boolean(fieldErrors.documents);

  useEffect(() => {
    if (emphasizeMissing && hasMissing) setCollapsed(false);
  }, [emphasizeMissing, hasMissing]);

  const handleFileUpload = async (fileList: FileList | File[]) => {
    if (readOnly) return;
    const list = blockDuplicateFiles(Array.from(fileList), files); // dup-block-104
    if (!list.length) return;

    let nextFiles = [...files];
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      setUploading(true);
      setUploadProgress({ name: file.name, percent: null, index: i + 1, total: list.length });
      try {
        const formData = new FormData();
        formData.append("entityType", uploadEntityType);
        formData.append("file", file);

        const res = await api.post("/api/uploads", formData, {
          headers: { "Content-Type": "multipart/form-data" },
          // 99% par cap: 100% tab dikhta ha jab server ka jawab aa jaye
          onUploadProgress: (ev) => {
            const pct = ev.total ? Math.min(99, Math.round((ev.loaded / ev.total) * 100)) : null;
            setUploadProgress({ name: file.name, percent: pct, index: i + 1, total: list.length });
          },
        });

        const uploadedPath = res.data?.filePath || res.data?.path || "";
        const newFile: QuotationFileItem = {
          name: file.name,
          original_name: file.name,
          path: uploadedPath,
          size: file.size,
        };

        setUploadProgress({ name: file.name, percent: 100, index: i + 1, total: list.length });
        nextFiles = [...nextFiles, newFile];
        onFilesChange(nextFiles);
        toast.success(`Attached "${file.name}"`);
        // 100% thori der nazar aaye (bar ka animation poora ho)
        await new Promise((resolve) => setTimeout(resolve, 600));
      } catch (err: any) {
        toast.error(err?.response?.data?.message || `Failed to upload "${file.name}"`);
      } finally {
        setUploading(false);
        setUploadProgress(null);
      }
    }
  };

  const handleRemoveFile = (index: number) => {
    if (readOnly) return;
    const withPathIndices: number[] = [];
    files.forEach((f, i) => {
      if (f.path) withPathIndices.push(i);
    });
    const fileIndex = withPathIndices[index];
    if (fileIndex == null) return;
    onFilesChange(files.filter((_, i) => i !== fileIndex));
  };

  return (
    <div className={`q-quotation-card${hasMissing ? " q-quotation-card--missing" : ""}`}>
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand File Attachments" : "Collapse File Attachments"}
      >
        <h2 className="q-card-title">
          File Attachments
          {required ? <span className="text-red-500"> *</span> : null}
          {hasMissing ? (
            <span className="q-quotation-card__missing-pill">
              <AlertCircle className="w-3 h-3" aria-hidden />
              Missing
            </span>
          ) : null}
        </h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body q-file-attach">
            <QuotationItemAttachmentsField
              files={toLineFiles(files)}
              uploading={uploading}
              uploadProgress={uploadProgress}
              onUpload={handleFileUpload}
              onRemove={handleRemoveFile}
              readOnly={readOnly}
            />
            {hasMissing ? (
              <span className="q-field-helper mt-2 block">
                {fieldErrors.documents || "Document is required."}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
