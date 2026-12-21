import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const W = 300;
const H = 240;
type Preview = { src: string; left: number; top: number };

/** Items table ke thumbnail par mouse le jane se bara preview. */
export function ThumbHoverPreview() {
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    let current: Element | null = null;
    const hide = () => {
      current = null;
      setPreview(null);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !(e.target instanceof Element)) return;
      const thumb = e.target.closest(".items-fp .fp-list .fp-thumb");
      if (thumb === current) return;
      if (!thumb) return hide();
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
      if (!src) return setPreview(null);
      const r = thumb.getBoundingClientRect();
      const left = r.right + 12 + W <= window.innerWidth ? r.right + 12 : Math.max(8, r.left - W - 12);
      const top = Math.min(Math.max(8, r.top + r.height / 2 - H / 2), Math.max(8, window.innerHeight - H - 8));
      setPreview({ src, left, top });
    };
    // Click: full image new tab mein (side panel nahi khulta)
    const openFull = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      const img = e.target.closest(".items-fp .fp-list .fp-thumb")?.querySelector("img");
      if (!img?.src) return;
      e.preventDefault();
      e.stopPropagation();
      hide();
      let url = img.src;
      if (url.startsWith("data:")) {
        // Browser data: URL ko new tab mein nahi kholta, is liye blob banate hain
        const [head, body] = url.split(",");
        const bytes = head.includes("base64") ? atob(body) : decodeURIComponent(body);
        const type = head.slice(5).split(";")[0];
        url = URL.createObjectURL(new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], { type }));
      }
      window.open(url, "_blank", "noopener,noreferrer");
    };
    document.addEventListener("click", openFull, true);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("click", openFull, true);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!preview) return null;
  return createPortal(
    <div key={preview.src} className="thumb-preview" style={{ left: preview.left, top: preview.top, width: W, height: H }} aria-hidden>
      <img src={preview.src} alt="" />
    </div>,
    document.body
  );
}