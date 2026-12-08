import React, { useEffect, useState } from "react";
import { FileBadge, UploadCloud, X, FileText, Search, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { itemService } from "../../../api/itemService";
import { PdfThumbnail } from "../../shared/PdfThumbnail";
import { FileUpload } from "../../forms/FileUpload";
import type { AttachedFile } from "../../forms/FileUpload";

interface Props {
  jobId?: number | string;
  catalogItemId?: number | null;
}

export const JobCertificatesTab: React.FC<Props> = ({ catalogItemId }) => {
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);

  useEffect(() => {
    if (!catalogItemId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await itemService.getConsolidatedCertifications(catalogItemId);
        const list = data?.certifications ?? data?.items ?? (Array.isArray(data) ? data : []);
        if (!cancelled) setCerts(list);
      } catch (err) {
        console.error("Failed to load certificates:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [catalogItemId]);

  const handleUpload = async () => {
    if (!catalogItemId || !files.length) return;
    setIsUploading(true);
    try {
      for (const f of files) {
        await itemService.uploadCertification(catalogItemId, f.file, "");
      }
      toast.success("Certificates uploaded successfully");
      setFiles([]);
      setShowUploadModal(false);
      
      // Reload
      const data = await itemService.getConsolidatedCertifications(catalogItemId);
      setCerts(data?.certifications ?? data?.items ?? (Array.isArray(data) ? data : []));
    } catch (err: any) {
      toast.error(err.message || "Failed to upload");
    } finally {
      setIsUploading(false);
    }
  };

  const removeCert = async (cert: any) => {
    const filePath = cert.path || cert.url;
    if (!catalogItemId || !filePath) return;
    if (!window.confirm("Delete this certificate?")) return;
    
    try {
      await itemService.deleteCertification(catalogItemId, filePath);
      setCerts(certs.filter((c) => (c.path || c.url) !== filePath));
      toast.success("Certificate removed");
    } catch (err) {
      toast.error("Failed to delete certificate");
    }
  };



  const filteredCerts = certs.filter(c => {
    const name = (c.name || c.title || c.type || "").toLowerCase();
    const type = (c.type || "").toLowerCase();
    const query = searchQuery.toLowerCase();
    return name.includes(query) || type.includes(query);
  });

  if (loading) {
    return (
      <div className="flex justify-center items-center h-48">
        <Loader2 className="w-8 h-8 text-gray-300 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#1F192F]">Quality Certificates</h3>
          <p className="text-sm text-gray-500 mt-1">Manage Material Test Reports (MTRs), CoCs, and compliance docs.</p>
        </div>
        <button
          onClick={() => setShowUploadModal(!showUploadModal)}
          className="flex items-center gap-2 px-4 py-2 bg-[#A00000] text-white text-sm font-semibold rounded-xl hover:bg-[#8A0E1A] transition-colors"
        >
          <UploadCloud className="w-4 h-4" />
          {showUploadModal ? "Cancel Upload" : "Upload Certificate"}
        </button>
      </div>

      {showUploadModal && catalogItemId && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm animate-in fade-in slide-in-from-top-2">
          <FileUpload 
            files={files} 
            onFilesSelect={(newFiles) => setFiles([...files, ...newFiles].slice(0, 5))}
            onFileRemove={(index) => setFiles(files.filter((_, i) => i !== index))}
          />
          <div className="flex justify-end mt-4">
            <button
              onClick={handleUpload}
              disabled={isUploading || !files.length}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#1F192F] text-white text-sm font-bold rounded-xl hover:bg-black transition-colors disabled:opacity-50"
            >
              {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
              {isUploading ? "Uploading..." : "Confirm Upload"}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
        <Search className="w-4 h-4 text-gray-400 mr-2" />
        <input
          type="text"
          placeholder="Search certificates..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-transparent border-none outline-none text-sm w-full text-gray-700"
        />
      </div>

      {filteredCerts.length === 0 ? (
        <div className="border border-gray-100 rounded-2xl p-10 text-center flex flex-col items-center">
          <div className="w-16 h-16 bg-[#FDF4F6] text-[#A00000] rounded-full flex items-center justify-center mb-4">
            <FileBadge className="w-8 h-8" />
          </div>
          <h4 className="text-gray-900 font-semibold text-lg">No certificates found</h4>
          <p className="text-gray-500 text-sm mt-1 max-w-sm">Upload Material Test Reports, Certificates of Conformance, or other quality documentation to track compliance.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCerts.map((cert, idx) => {
            const url = cert.url || cert.path;
            const isPdf = /\.(pdf)$/i.test(url);
            const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
            
            return (
              <div key={cert.id || idx} className="border border-gray-100 bg-white rounded-xl p-4 flex flex-col hover:border-[#A00000]/30 transition-colors group relative shadow-sm">
                <button 
                  onClick={() => removeCert(cert)}
                  className="absolute top-2 right-2 p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity z-10"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="flex gap-4 mb-3">
                  <div className="w-16 h-16 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center shrink-0 overflow-hidden relative">
                    {isPdf ? (
                       <PdfThumbnail url={`/${url.replace(/^\//, "")}`} width={120} height={120} />
                    ) : isImg ? (
                       <img src={`/${url.replace(/^\//, "")}`} alt="preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="p-2 rounded-lg bg-gray-50 text-gray-400">
                        <FileText className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pt-1">
                    <p className="text-sm font-semibold text-gray-900 truncate" title={cert.name || cert.title}>{cert.name || cert.title || `Certificate ${idx + 1}`}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded uppercase">{cert.type || "DOC"}</span>
                      {cert.uploadedAt && <span className="text-[10px] font-semibold text-gray-400">{cert.uploadedAt}</span>}
                    </div>
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-end pt-3 border-t border-gray-50">

                  {url && (
                    <a 
                      href={`/${url.replace(/^\//, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-[#A00000] hover:underline"
                    >
                      View Document
                    </a>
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
