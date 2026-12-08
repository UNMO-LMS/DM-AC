import React, { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { DashboardLayout } from "./DashboardLayout";

export const LegacyWrapper: React.FC = () => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [searchParams] = useSearchParams();
  const urlParam = searchParams.get("url") || "/dashboard/index.html";

  // Prefer the encoded legacy path as-is (it may already include ?view=...).
  // Only append leftover query params when the legacy URL has no query yet.
  const leftover = new URLSearchParams(searchParams);
  leftover.delete("url");
  const leftoverQs = leftover.toString();
  const src =
    leftoverQs && !urlParam.includes("?")
      ? `${urlParam}?${leftoverQs}`
      : urlParam;

  useEffect(() => {
    if (iframeRef.current) {
      const handleLoad = () => {
        console.log(`Loaded legacy view: ${src}`);
      };
      iframeRef.current.addEventListener("load", handleLoad);
      return () => {
        if (iframeRef.current) {
          iframeRef.current.removeEventListener("load", handleLoad);
        }
      };
    }
  }, [src]);

  return (
    <DashboardLayout>
      <div className="flex-1 w-full h-full flex flex-col bg-white overflow-hidden">
        <iframe
          ref={iframeRef}
          src={src}
          title="Legacy Content"
          className="flex-1 w-full h-full border-none"
        />
      </div>
    </DashboardLayout>
  );
};
