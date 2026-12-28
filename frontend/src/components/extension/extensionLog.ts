// Diagnostic log for the extension canvas. No form values or request bodies are recorded.
const KEY = "mrp.extension.log";
const MAX_LINES = 3000;

let lines: string[] = read();

function read(): string[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function save() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* keep the log in memory only */
  }
}

function clean(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/(?<![\d.])\+?\d{9,}/g, "[number]")
    .replace(/\?[^\s"')]*/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 300);
}

export function extensionLog(type: string, message = "") {
  lines.push(`${new Date().toISOString()} ${type.padEnd(8)} ${clean(message)}`);
  if (lines.length > MAX_LINES) lines = lines.slice(-MAX_LINES);
}

export function downloadExtensionLog() {
  save();
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `extension-log-${new Date().toISOString().replace(/[:.]/g, "-")}.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function clearExtensionLog() {
  lines = [];
  save();
}

// Errors, warnings and slow API calls of one window (the page or a form iframe).
function watchWindow(win: Window & typeof globalThis, name: string): () => void {
  const onError = (event: ErrorEvent) => extensionLog("ERROR", `${name}: ${event.message}`);
  const onReject = (event: PromiseRejectionEvent) =>
    extensionLog("ERROR", `${name}: unhandled ${String(event.reason?.message ?? event.reason)}`);
  // Only that input happened, never what was typed. At most one line per 2s.
  let inputAt = 0;
  const onInput = (event: Event) => {
    if (name === "page" || performance.now() - inputAt < 2000) return;
    inputAt = performance.now();
    extensionLog("INPUT", `${name}: ${event.type}`);
  };
  win.addEventListener("keydown", onInput, true);
  win.addEventListener("pointerdown", onInput, true);
  win.addEventListener("error", onError);
  win.addEventListener("unhandledrejection", onReject);
  const original = { error: win.console.error, warn: win.console.warn };
  (["error", "warn"] as const).forEach((level) => {
    win.console[level] = (...args: unknown[]) => {
      const text = args.map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : "[object]"));
      extensionLog(level.toUpperCase(), `${name}: ${text.join(" ")}`);
      original[level].apply(win.console, args);
    };
  });
  let seen = win.performance.getEntriesByType("resource").length;
  const timer = window.setInterval(() => {
    const entries = win.performance.getEntriesByType("resource");
    entries.slice(seen).forEach((entry) => {
      if (entry.duration <= 500) return;
      const { pathname } = new URL(entry.name);
      // Dev server source files are not API calls.
      const source = /\.(tsx?|jsx?|css)$/.test(pathname) || pathname.includes("/node_modules/");
      const type = source ? "MODULE" : pathname.includes("/api/") ? "SLOW-API" : "";
      if (type) extensionLog(type, `${name}: ${pathname} ${Math.round(entry.duration)}ms`);
    });
    seen = entries.length;
  }, 2000);
  return () => {
    window.clearInterval(timer);
    win.removeEventListener("keydown", onInput, true);
    win.removeEventListener("pointerdown", onInput, true);
    win.removeEventListener("error", onError);
    win.removeEventListener("unhandledrejection", onReject);
    win.console.error = original.error;
    win.console.warn = original.warn;
  };
}

export function startExtensionLog(stage: HTMLElement): () => void {
  extensionLog("START", `${import.meta.env.DEV ? "DEV" : "PROD"} build, screen ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}`);
  extensionLog("BROWSER", navigator.userAgent);

  const where = (target: EventTarget | null) => {
    const element = target as Element | null;
    const button = element?.closest("button, a");
    if (button) return `button "${button.getAttribute("aria-label") || button.getAttribute("title") || button.textContent}"`;
    return element?.closest<HTMLElement>(".xc-item")?.dataset.kind ?? "background";
  };

  let busyUntil = 0;
  let pressed: { at: number; on: string } | null = null;
  let wheels = 0;
  const onDown = (event: PointerEvent) => {
    pressed = { at: performance.now(), on: where(event.target) };
  };
  const onUp = () => {
    if (!pressed) return;
    extensionLog("POINTER", `${pressed.on}, held ${Math.round(performance.now() - pressed.at)}ms`);
    pressed = null;
    busyUntil = performance.now() + 500;
  };
  const onWheel = () => {
    wheels += 1;
    busyUntil = performance.now() + 500;
  };
  stage.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  stage.addEventListener("wheel", onWheel, { capture: true, passive: true });

  // Frame rate, measured only while the canvas is being moved.
  let frame = 0;
  let last = performance.now();
  let count = 0;
  let total = 0;
  let worst = 0;
  const tick = (now: number) => {
    const delta = now - last;
    last = now;
    if (pressed || now < busyUntil) {
      count += 1;
      total += delta;
      worst = Math.max(worst, delta);
    }
    if (count && (total >= 1000 || (!pressed && now >= busyUntil))) {
      const zoom = stage.querySelector(".xc-tool--zoom")?.textContent ?? "";
      extensionLog("FPS", `${Math.round((count * 1000) / total)} avg, worst frame ${Math.round(worst)}ms, zoom ${zoom}, wheel ${wheels}`);
      count = total = worst = wheels = 0;
    }
    frame = window.requestAnimationFrame(tick);
  };
  frame = window.requestAnimationFrame(tick);

  let longTasks: PerformanceObserver | null = null;
  try {
    longTasks = new PerformanceObserver((list) =>
      list.getEntries().forEach((entry) => {
        if (entry.duration > 80) extensionLog("LONGTASK", `${Math.round(entry.duration)}ms${document.hidden ? " (tab hidden)" : ""}`);
      })
    );
    longTasks.observe({ entryTypes: ["longtask"] });
  } catch {
    extensionLog("INFO", "long task timing is not available in this browser");
  }

  const stops = [watchWindow(window, "page")];
  const watched = new WeakSet<Document>();
  const timer = window.setInterval(() => {
    stage.querySelectorAll("iframe").forEach((iframe) => {
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow as (Window & typeof globalThis) | null;
      if (!doc || !win || watched.has(doc) || win.location.href === "about:blank") return;
      watched.add(doc);
      stops.push(watchWindow(win, iframe.title));
    });
    save();
  }, 1000);

  return () => {
    extensionLog("STOP");
    window.cancelAnimationFrame(frame);
    window.clearInterval(timer);
    longTasks?.disconnect();
    stops.forEach((stop) => stop());
    stage.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("pointerup", onUp, true);
    stage.removeEventListener("wheel", onWheel, true);
    save();
  };
}
