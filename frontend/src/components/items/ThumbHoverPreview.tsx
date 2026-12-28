import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";

const W = 300;
const H = 240;
type Preview = { src: string; left: number; top: number };

/** Items table ke thumbnail par mouse le jane se bara preview. */
export function ThumbHoverPreview() {
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    let current: Element | null = null;
    let currentSrc = "";
    let currentPdfUrl = "";
    let hideTimer: number | null = null;
    const cancelHide = () => {
      if (hideTimer != null) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    };
    const hide = () => {
      cancelHide();
      current = null;
      currentSrc = "";
      currentPdfUrl = "";
      setPreview(null);
    };
    const scheduleHide = () => {
      cancelHide();
      hideTimer = window.setTimeout(hide, 150);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !(e.target instanceof Element)) return;
      if (e.target.closest(".thumb-preview")) {
        cancelHide();
        return;
      }
      const thumb = e.target.closest(".items-fp .fp-list .fp-thumb");
      if (thumb === current) {
        if (thumb) cancelHide();
        return;
      }
      if (!thumb) {
        if (current) scheduleHide();
        return;
      }
      cancelHide();
      current = thumb;
      let src = thumb.querySelector("img")?.src || "";
      const canvas = thumb.querySelector("canvas");
      if (!src && canvas) {
        try {
          src = canvas.toDataURL();
        } catch {
          src = "";
        }
      }
      currentSrc = src;
      currentPdfUrl = thumb.getAttribute("data-pdf-url") || "";
      if (!src) return setPreview(null);
      const r = thumb.getBoundingClientRect();
      const left = r.right + 12 + W <= window.innerWidth ? r.right + 12 : Math.max(8, r.left - W - 12);
      const top = Math.min(Math.max(8, r.top + r.height / 2 - H / 2), Math.max(8, window.innerHeight - H - 8));
      setPreview({ src, left, top });
    };
    // Click: PDF ho to PDF file khole, warna full image new tab mein (side panel nahi khulta)
    const openFull = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      const thumbEl = e.target.closest(".items-fp .fp-list .fp-thumb");
      const inPreview = Boolean(e.target.closest(".thumb-preview"));
      if (!thumbEl && !inPreview) return;

      const pdfUrl = thumbEl?.getAttribute("data-pdf-url") || (inPreview ? currentPdfUrl : "");
      if (pdfUrl) {
        e.preventDefault();
        e.stopPropagation();
        hide();
        fetchAuthenticatedBlobUrl(pdfUrl)
          .then(({ objectUrl }) => {
            window.open(objectUrl, "_blank", "noopener,noreferrer");
          })
          .catch(() => {
            window.open(pdfUrl, "_blank", "noopener,noreferrer");
          });
        return;
      }

      const thumbImg = thumbEl?.querySelector("img");
      const previewImg = e.target.closest(".thumb-preview")?.querySelector("img");
      let url = thumbImg?.src || previewImg?.src || "";
      if (!url && inPreview) url = currentSrc;
      if (!url) return;
      e.preventDefault();
      e.stopPropagation();
      hide();
      if (url.startsWith("data:")) {
        // Browser data: URL ko new tab mein nahi kholta, is liye blob banate hain
        const [head, body] = url.split(",");
        const bytes = head.includes("base64") ? atob(body) : decodeURIComponent(body);
        const type = head.slice(5).split(";")[0];
        url = URL.createObjectURL(new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], { type }));
      }
      window.open(url, "_blank", "noopener,noreferrer");
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest(".thumb-preview")) return;
      hide();
    };
    document.addEventListener("click", openFull, true);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", hide, true);
    return () => {
      cancelHide();
      document.removeEventListener("click", openFull, true);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!preview) return null;
  return createPortal(
    <div
      key={preview.src}
      className="thumb-preview"
      style={{ left: preview.left, top: preview.top, width: W, height: H, pointerEvents: "auto", cursor: "zoom-in" }}
      aria-hidden
    >
      <img src={preview.src} alt="" />
    </div>,
    document.body
  );
}