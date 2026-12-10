import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

interface Props {
  url: string;
  alt?: string;
}

export const JobTravelerQrCode: React.FC<Props> = ({ url, alt = "Job QR code" }) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!url) {
      setSrc(null);
      return;
    }
    QRCode.toDataURL(url, {
      width: 88,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" },
      errorCorrectionLevel: "H",
    })
      .then((dataUrl) => {
        if (!cancelled) setSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!src) {
    return <div style={{ width: 88, height: 88, margin: "0 auto" }} />;
  }

  return <img src={src} width={88} height={88} alt={alt} />;
};
