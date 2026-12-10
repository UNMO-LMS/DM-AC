import React, { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";

interface Props {
  url: string;
  alt?: string;
  className?: string;
  fallback?: React.ReactNode;
}

/** Small thumbnail for attachment lists — works with /api/ raw URLs. */
export const AuthenticatedThumb: React.FC<Props> = ({
  url,
  alt = "",
  className = "w-full h-full object-contain bg-white",
  fallback = <FileText className="w-6 h-6 text-gray-400" />,
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let revoke = () => {};

    setFailed(false);
    setSrc(null);

    (async () => {
      try {
        const result = await fetchAuthenticatedBlobUrl(url.split("#")[0]);
        revoke = result.revoke;
        if (!cancelled) setSrc(result.objectUrl);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      revoke();
    };
  }, [url]);

  if (failed || !src) {
    return <>{fallback}</>;
  }

  return <img src={src} alt={alt} onError={() => setFailed(true)} className={className} />;
};
