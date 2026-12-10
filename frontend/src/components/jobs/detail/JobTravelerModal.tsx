import React, { useEffect, useState } from "react";
import { X, Download, Loader2, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import { jobService } from "../../../api/jobService";
import { downloadJobTravelerPdf } from "../../../lib/jobTravelerPdf";

interface Props {
  jobId: number | string;
  onClose: () => void;
}

export const JobTravelerModal: React.FC<Props> = ({ jobId, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    (async () => {
      setLoading(true);
      try {
        const blob = await jobService.downloadTravelerPdf(jobId);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || err?.message || "Failed to load Job Traveler PDF.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [jobId]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadJobTravelerPdf(jobId);
      toast.success("Job Traveler PDF downloaded");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to download PDF.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-[#A00000] mb-3" />
        <p className="text-sm font-semibold text-gray-600">Generating Job Traveler PDF preview...</p>
      </div>
    );
  }

  if (error || !pdfUrl) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900">Job Traveler</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
          <p className="text-gray-900 font-semibold mb-1">Failed to load preview</p>
          <p className="text-sm text-gray-500">{error || "Could not generate traveler PDF preview"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col max-h-[90vh]">
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0 bg-gradient-to-r from-[#bf0b1b]/5 to-[#ffccd5]/10">
        <div>
          <h2 className="text-xl font-bold text-[#bf0b1b]">Job Traveler PDF</h2>
          <p className="text-sm text-gray-500 font-medium mt-0.5">Job #{jobId} document preview</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#A00000] text-white text-sm font-semibold rounded-xl hover:bg-[#8A0E1A] disabled:opacity-60"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {downloading ? "Downloading…" : "Download PDF"}
          </button>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-2">
            <X className="w-6 h-6" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 bg-gray-100 p-2">
        <iframe
          title="Job Traveler PDF"
          src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=1&zoom=page-width`}
          className="w-full h-[75vh] border-0 bg-white rounded-lg shadow-inner"
        />
      </div>
    </div>
  );
};

