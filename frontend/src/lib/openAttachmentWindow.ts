const LEVELS = [50, 75, 100, 125, 150];

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  txt: "text/plain",
  csv: "text/plain",
};

const CSS = `
  body { margin: 0; height: 100vh; display: flex; flex-direction: column; font-family: Inter, system-ui, sans-serif; background: #f1f5f9; }
  header { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #fff; border-bottom: 1px solid #e2e8f0; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 600; color: #0f172a; }
  .zoom { display: inline-flex; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
  .zoom button { min-width: 46px; height: 30px; border: 0; border-left: 1px solid #cbd5e1; background: #fff; font-size: 12px; font-variant-numeric: tabular-nums; cursor: pointer; }
  .zoom button:first-child { border-left: 0; }
  .zoom button[aria-pressed="true"] { background: #A00000; color: #fff; }
  .download { font-size: 12px; font-weight: 600; color: #A00000; text-decoration: none; }
  .level { min-width: 44px; text-align: right; font-size: 12px; font-weight: 600; color: #475569; font-variant-numeric: tabular-nums; }
  .hint { font-size: 11px; color: #94a3b8; white-space: nowrap; }
  @media (max-width: 800px) { .hint { display: none; } }
  main { flex: 1; min-height: 0; overflow: auto; display: flex; overscroll-behavior: contain; }
  main.pan { cursor: grab; user-select: none; }
  main.pan:active { cursor: grabbing; }
  .stage { margin: auto; display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 12px; flex-shrink: 0; }
  .stage canvas, .stage img { display: block; flex-shrink: 0; max-width: none; background: #fff; box-shadow: 0 1px 6px rgba(15, 23, 42, 0.18); }
  pre { margin: 0; align-self: flex-start; padding: 16px; white-space: pre-wrap; word-break: break-word; color: #0f172a; }
  iframe { width: 100%; height: 100%; border: 0; background: #fff; }
  p { margin: auto; font-size: 14px; color: #475569; }
`;

const extOf = (value: string) => value.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? "";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const MAX_CANVAS_PIXELS = 16_000_000;

type Item = { el: HTMLElement; width: number; height: number };

/** PDF ko pdf.js se canvas par banata hai, taake zoom aur gestures hamare haath mein rahein. */
async function loadPdf(popup: Window, main: HTMLElement, stage: HTMLElement, blob: Blob) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  popup.addEventListener("pagehide", () => void task.destroy());
  const pdf = await task.promise;

  const pages: (Item & { el: HTMLCanvasElement; number: number; scale: number })[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    // 96/72: 100% par size Chrome ke PDF viewer jaisa
    const view = (await pdf.getPage(number)).getViewport({ scale: 96 / 72 });
    const el = popup.document.createElement("canvas");
    stage.appendChild(el);
    pages.push({ el, number, width: view.width, height: view.height, scale: 0 });
  }

  let zoom = 1;
  let busy = false;
  let timer = 0;

  // Sirf nazar aane wale pages, ek waqt mein ek
  const paint = async () => {
    if (busy) return;
    busy = true;
    try {
      for (;;) {
        const box = main.getBoundingClientRect();
        const next = pages.find((p) => {
          const r = p.el.getBoundingClientRect();
          return p.scale !== zoom && r.bottom > box.top - 400 && r.top < box.bottom + 400;
        });
        if (!next || popup.closed) break;
        const target = zoom;
        const page = await pdf.getPage(next.number);
        const wanted = (96 / 72) * target * (popup.devicePixelRatio || 1);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height)));
        const viewport = page.getViewport({ scale });
        // Fonts app wale document mein load hote hain, is liye pehle yahan render phir popup mein copy
        const buffer = document.createElement("canvas");
        buffer.width = Math.round(viewport.width);
        buffer.height = Math.round(viewport.height);
        // "print" intent requestAnimationFrame par nahi rukta jab app wala tab peeche ho
        await page.render({ canvas: buffer, viewport, intent: "print" }).promise;
        next.el.width = buffer.width;
        next.el.height = buffer.height;
        next.el.getContext("2d")?.drawImage(buffer, 0, 0);
        next.scale = target;
      }
    } finally {
      busy = false;
    }
  };

  const schedule = (value: number) => {
    zoom = value;
    popup.clearTimeout(timer);
    timer = popup.setTimeout(() => void paint(), 160);
  };
  main.addEventListener("scroll", () => schedule(zoom), { passive: true });
  return { items: pages as Item[], onZoom: schedule };
}

/** Buttons, Ctrl+scroll / pinch, drag, double click aur keyboard se zoom. */
function createZoom(popup: Window, main: HTMLElement, group: HTMLElement, level: HTMLElement) {
  let zoom = 1;
  let stage: HTMLElement | null = null;
  let items: Item[] = [];
  let wheelAlwaysZooms = false;
  let onZoom: (value: number) => void = () => {};

  const apply = () => {
    items.forEach(({ el, width, height }) => {
      el.style.width = `${width * zoom}px`;
      el.style.height = `${height * zoom}px`;
    });
    level.textContent = `${Math.round(zoom * 100)}%`;
    group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === level.textContent)));
    onZoom(zoom);
  };

  // x, y wahi jagah hai jo zoom ke baad bhi cursor ke neeche rehni chahiye
  const zoomTo = (value: number, x?: number, y?: number) => {
    const box = main.getBoundingClientRect();
    const px = x ?? box.left + box.width / 2;
    const py = y ?? box.top + box.height / 2;
    const before = stage?.getBoundingClientRect();
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
    apply();
    const after = stage?.getBoundingClientRect();
    if (!before || !after || !before.width || !before.height) return;
    main.scrollLeft += after.left + ((px - before.left) / before.width) * after.width - px;
    main.scrollTop += after.top + ((py - before.top) / before.height) * after.height - py;
  };

  main.addEventListener(
    "wheel",
    (e) => {
      if (!stage || !(e.ctrlKey || e.metaKey || wheelAlwaysZooms)) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomTo(zoom * Math.exp(-Math.max(-25, Math.min(25, delta)) * 0.01), e.clientX, e.clientY);
    },
    { passive: false },
  );

  let drag: { x: number; y: number; left: number; top: number } | null = null;
  main.addEventListener("pointerdown", (e) => {
    if (!stage || e.button !== 0 || e.pointerType === "touch") return;
    // Scrollbar par click ko drag na samjho
    if (e.target === main && (e.offsetX >= main.clientWidth || e.offsetY >= main.clientHeight)) return;
    e.preventDefault();
    drag = { x: e.clientX, y: e.clientY, left: main.scrollLeft, top: main.scrollTop };
    main.setPointerCapture(e.pointerId);
  });
  main.addEventListener("pointermove", (e) => {
    if (!drag) return;
    main.scrollLeft = drag.left - (e.clientX - drag.x);
    main.scrollTop = drag.top - (e.clientY - drag.y);
  });
  const stop = () => {
    drag = null;
  };
  main.addEventListener("pointerup", stop);
  main.addEventListener("pointercancel", stop);
  main.addEventListener("dblclick", (e) => {
    if (stage) zoomTo(zoom > 1.01 ? 1 : 2, e.clientX, e.clientY);
  });

  popup.document.addEventListener("keydown", (e) => {
    if (!stage || !(e.ctrlKey || e.metaKey) || !["+", "=", "-", "0"].includes(e.key)) return;
    e.preventDefault();
    zoomTo(e.key === "0" ? 1 : e.key === "-" ? zoom / 1.2 : zoom * 1.2);
  });

  return {
    zoomTo,
    attach(nextStage: HTMLElement, nextItems: Item[], options: { wheel?: boolean; onZoom?: (value: number) => void }) {
      stage = nextStage;
      items = nextItems;
      wheelAlwaysZooms = options.wheel ?? false;
      onZoom = options.onZoom ?? (() => {});
      main.classList.add("pan");
      apply();
    },
  };
}

/** source: file ka URL, ya function jo Blob laye (protected API ke liye). */
export function openAttachmentWindow(source: string | (() => Promise<Blob>), name: string) {
  const url = typeof source === "string" ? source : "";
  // Bahar ki site wali file CORS ki wajah se fetch nahi hoti, seedha tab kholo
  if (/^https?:/i.test(url) && new URL(url).origin !== window.location.origin) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const width = Math.round(window.outerWidth * 0.85);
  const height = Math.round(window.outerHeight * 0.9);
  const left = window.screenX + Math.round((window.outerWidth - width) / 2);
  const top = window.screenY + Math.round((window.outerHeight - height) / 2);
  // Click ke foran baad kholna zaroori hai, warna popup blocker rok deta hai
  const popup = window.open("", "_blank", `popup,width=${width},height=${height},left=${left},top=${top}`);
  if (!popup) {
    if (url) window.open(url, "_blank");
    else window.alert("Popup blocked hai. Browser mein popups allow karein.");
    return;
  }

  const doc = popup.document;
  const add = <K extends keyof HTMLElementTagNameMap>(parent: Node, tag: K, text = "") => {
    const el = doc.createElement(tag);
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };

  doc.title = name;
  add(doc.head, "style", CSS);
  const header = add(doc.body, "header");
  add(header, "span", name).className = "name";
  const group = add(header, "div");
  group.className = "zoom";
  const download = add(header, "a", "Download");
  download.className = "download";
  const main = add(doc.body, "main");
  add(main, "p", "Loading...");

  const level = add(header, "span", "100%");
  level.className = "level";
  header.insertBefore(level, download);
  const hint = add(header, "span");
  hint.className = "hint";
  header.insertBefore(hint, download);

  let type: string | undefined = TYPES[extOf(name)] ?? TYPES[extOf(url)];
  let blobUrl = "";
  const viewer = createZoom(popup, main, group, level);

  const showFrame = () => {
    main.textContent = "";
    const frame = add(main, "iframe");
    frame.title = name;
    frame.src = blobUrl;
  };
  const newStage = () => {
    main.textContent = "";
    const stage = add(main, "div");
    stage.className = "stage";
    return stage;
  };

  const render = async (blob: Blob) => {
    if (!type) {
      main.textContent = "";
      add(main, "p", "Preview available nahi, Download use karein.");
    } else if (type.startsWith("image/")) {
      const stage = newStage();
      const img = add(stage, "img");
      img.alt = name;
      img.draggable = false;
      img.src = blobUrl;
      await img.decode();
      const width = img.naturalWidth || 800;
      const height = img.naturalHeight || 600;
      // 100% = window mein poori image
      const fit = Math.min(1, (main.clientWidth - 24) / width, (main.clientHeight - 24) / height);
      hint.textContent = "Scroll: zoom | Drag: move";
      viewer.attach(stage, [{ el: img, width: width * fit, height: height * fit }], { wheel: true });
    } else if (type === "application/pdf") {
      try {
        const stage = newStage();
        const { items, onZoom } = await loadPdf(popup, main, stage, blob);
        hint.textContent = "Ctrl+Scroll / pinch: zoom | Drag: move";
        viewer.attach(stage, items, { onZoom });
      } catch (error) {
        console.error("PDF preview", error);
        showFrame();
      }
    } else {
      const text = await blob.text();
      main.textContent = "";
      const pre = add(main, "pre", text);
      hint.textContent = "Ctrl+Scroll: zoom";
      viewer.attach(pre, [], { onZoom: (z) => (pre.style.fontSize = `${13 * z}px`) });
      main.classList.remove("pan");
    }
  };

  LEVELS.forEach((value) => {
    const button = add(group, "button", `${value}%`);
    button.type = "button";
    button.setAttribute("aria-label", `Zoom to ${value}%`);
    button.setAttribute("aria-pressed", String(value === 100));
    button.addEventListener("click", () => viewer.zoomTo(value / 100));
  });

  const load =
    typeof source === "string"
      ? fetch(source, { credentials: "include" }).then((r) => {
          // text/html ka matlab file nahi mili (app ka index page aa gaya)
          if (!r.ok || r.headers.get("content-type")?.includes("text/html")) throw new Error(String(r.status));
          return r.blob();
        })
      : source();

  load
    .then((blob) => {
      if (popup.closed) return;
      if (!type && Object.values(TYPES).includes(blob.type)) type = blob.type;
      const makeUrl = (popup as Window & typeof globalThis).URL;
      blobUrl = makeUrl.createObjectURL(type ? new Blob([blob], { type }) : blob);
      download.href = blobUrl;
      const ext = Object.keys(TYPES).find((key) => TYPES[key] === type);
      download.download = !ext || TYPES[extOf(name)] ? name : `${name}.${ext}`;
      return render(blob);
    })
    .catch(() => {
      main.textContent = "";
      add(main, "p", "File load nahi ho saki.");
    });
}

/** target="_blank" wale upload links bhi isi window mein kholta hai. */
export function installAttachmentLinkHandler() {
  document.addEventListener(
    "click",
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const link = (e.target as Element | null)?.closest?.('a[target="_blank"]');
      const href = link?.getAttribute("href") ?? "";
      if (!link || link.hasAttribute("download") || !/(^|\/)uploads\//.test(href)) return;
      e.preventDefault();
      const file = href.split(/[?#]/)[0].split("/").pop() || "Attachment";
      openAttachmentWindow(href, file);
    },
    true,
  );
}
