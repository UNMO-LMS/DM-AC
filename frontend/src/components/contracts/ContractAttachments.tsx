import React, { useState } from "react";
import toast from "react-hot-toast";
import { Upload, X, File as FileIcon, Loader2 } from "lucide-react";
import { api } from "../../lib/api";

interface ContractAttachmentsProps {
  contractId?: number;
  contractNo?: string;
  attachments: string[];
  onUpdate: (newAttachments: string[]) => void;
  pendingFiles?: File[];
  onAddPendingFiles?: (files: File[]) => void;
  onRemovePendingFile?: (idx: number) => void;
}

export const ContractAttachments: React.FC<ContractAttachmentsProps> = ({
  contractId,
  contractNo,
  attachments,
  onUpdate,
  pendingFiles = [],
  onAddPendingFiles,
  onRemovePendingFile,
}) => {
  const [uploading, setUploading] = useState(false);
  const isNew = !contractId || !contractNo;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    if (isNew) {
      if (onAddPendingFiles) {
        onAddPendingFiles(Array.from(e.target.files));
      }
      e.target.value = "";
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append("contractId", contractId.toString());
    formData.append("contractNo", contractNo);
    
    Array.from(e.target.files).forEach((file) => {
      formData.append("attachments", file);
    });

    try {
      const res = await api.post("/api/contract-files", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data.ok) {
        onUpdate(res.data.files);
        toast.success("Files uploaded successfully");
      } else {
        toast.error(res.data.message || "Failed to upload files");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (filename: string) => {
    if (!confirm(`Are you sure you want to delete ${filename}?`)) return;
    
    try {
      const res = await api.delete(`/api/contract-files/${contractId}/${filename}`);
      if (res.data.ok) {
        onUpdate(res.data.files);
        toast.success("File deleted successfully");
      } else {
        toast.error(res.data.message || "Failed to delete file");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Delete failed");
    }
  };

  return (
    <div className="mt-8 border-t border-gray-100 pt-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Attachments</h3>
          <p className="text-sm text-gray-500">Upload related files for this contract.</p>
        </div>
        <div>
          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-[#A00000] text-white text-sm font-semibold rounded-lg hover:bg-red-800 transition-colors">
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? "Uploading..." : "Upload Files"}
            <input
              type="file"
              multiple
              className="hidden"
              onChange={handleFileUpload}
              disabled={uploading}
            />
          </label>
        </div>
      </div>

      {attachments.length === 0 && pendingFiles.length === 0 ? (
        <div className="text-center py-8 bg-gray-50 rounded-lg border border-dashed border-gray-300">
          <p className="text-gray-500 text-sm">No attachments yet. Click the button above to select files.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Uploaded files */}
          {attachments.map((file, idx) => (
            <li key={`uploaded-${idx}`} className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg shadow-sm">
              <div className="flex items-center gap-3 overflow-hidden">
                <FileIcon className="w-5 h-5 text-gray-400 shrink-0" />
                <a
                  href={`/uploads/contracts/${contractNo}/${file}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-blue-600 hover:underline truncate"
                  title={file}
                >
                  {file}
                </a>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(file)}
                className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                title="Delete file"
              >
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}

          {/* Pending files (not uploaded yet) */}
          {pendingFiles.map((file, idx) => (
            <li key={`pending-${idx}`} className="flex items-center justify-between p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg shadow-sm">
              <div className="flex items-center gap-3 overflow-hidden">
                <FileIcon className="w-5 h-5 text-gray-400 shrink-0" />
                <span className="text-sm font-medium text-gray-600 truncate" title={file.name}>
                  {file.name} <span className="text-xs text-gray-400">(Pending)</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => onRemovePendingFile?.(idx)}
                className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                title="Remove file"
              >
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
