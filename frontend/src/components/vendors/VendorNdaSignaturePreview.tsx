import React, { useEffect, useState } from "react";

type Props = {
  vendorId: number;
  submissionId: string | number;
  className?: string;
};

/** Loads submission signature PNG via session cookie (admin/director only). */
export const VendorNdaSignaturePreview: React.FC<Props> = ({
  vendorId,
  submissionId,
  className = "",
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(
          `/api/vendors/${vendorId}/nda/submissions/${encodeURIComponent(String(submissionId))}/signature.png`,
          { credentials: "include" }
        );
        if (!res.ok) throw new Error("not found");
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setSrc(objectUrl);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [vendorId, submissionId]);

  if (failed) {
    return <p className="text-sm text-slate-500">Signature file not available.</p>;
  }

  if (!src) {
    return <p className="text-sm text-slate-400">Loading signature…</p>;
  }

  return (
    <img
      src={src}
      alt="Captured signature"
      className={`max-h-36 w-full max-w-md border border-slate-200 rounded-lg bg-white object-contain ${className}`}
    />
  );
};