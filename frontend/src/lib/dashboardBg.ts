import bgImage from "../assets/bg.png";

/** Shared dashboard background URL + preload so remounts don't flash empty. */
export const DASHBOARD_BG_URL = bgImage;

let ready = false;
let promise: Promise<void> | null = null;
const waiters = new Set<() => void>();

export function isDashboardBgReady() {
  return ready;
}

export function onDashboardBgReady(cb: () => void): () => void {
  if (ready) {
    cb();
    return () => {};
  }
  waiters.add(cb);
  return () => {
    waiters.delete(cb);
  };
}

export function preloadDashboardBg(): Promise<void> {
  if (ready) return Promise.resolve();
  if (promise) return promise;

  promise = new Promise<void>((resolve) => {
    const finish = () => {
      if (ready) {
        resolve();
        return;
      }
      ready = true;
      waiters.forEach((w) => w());
      waiters.clear();
      resolve();
    };

    const img = new Image();
    img.onload = finish;
    img.onerror = finish;
    img.src = bgImage;
    if (img.complete) finish();
  });

  return promise;
}

if (typeof window !== "undefined") {
  preloadDashboardBg();
}
