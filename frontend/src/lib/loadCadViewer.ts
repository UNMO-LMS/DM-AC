/** Loads the legacy AmpraCadViewer (Three.js + OCCT STEP parser) from dashboard assets. */

const CAD_VIEWER_MODULE_URL = "/dashboard/js/cad-viewer.js?v=12";
const CAD_MEASURE_MODULE_URL = "/dashboard/js/cad-measure.js?v=4";
const CAD_DIMENSIONS_PANEL_MODULE_URL = "/dashboard/js/cad-dimensions-panel.js?v=5";

export interface CadViewerInstance {
  loadFromUrl: (url: string, options?: { onProgress?: (text: string | null) => void }) => Promise<void>;
  resetView: () => void;
  fitToView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  toggleWireframe: () => void;
  toggleFullscreen: (wrapperEl?: HTMLElement | null) => void;
  downloadStep: (url: string, fileName?: string) => Promise<void>;
  captureThumbnail: (width?: number, height?: number) => Promise<Blob | null>;
  refreshLayout: () => void;
  renderer?: { domElement?: HTMLElement };
  controls?: {
    autoRotate?: boolean;
    autoRotateSpeed?: number;
    addEventListener?: (evt: string, cb: () => void) => void;
    removeEventListener?: (evt: string, cb: () => void) => void;
  };
  dispose: () => void;
  rebuildFeatureLookup?: (dimensions: unknown) => void;
  enableFeaturePicking?: (options: {
    panel?: { dimensions?: unknown; selectFeatureById?: (id: number, opts?: { scroll?: boolean }) => void; clearFeatureSelection?: () => void };
    isMeasureActive?: () => boolean;
    onShowPanel?: () => void;
  }) => void;
  highlightFromDimensionItem?: (item: unknown) => void;
  getSectionState?: () => {
    enabled: boolean;
    axis: string;
    distance: number;
    angle: number;
    flip: boolean;
    hatch: boolean;
    color: string;
    distanceMin: number;
    distanceMax: number;
    sweeping: boolean;
    openMeshFallback: boolean;
  };
  setSectionState?: (partial: Record<string, unknown>, opts?: { pauseSweep?: boolean }) => void;
  enableSection?: (opts?: { animate?: boolean }) => void;
  clearSection?: (opts?: { animate?: boolean }) => void;
  toggleSectionSweep?: (on?: boolean) => void;
  pauseSectionSweep?: () => void;
  pickSurfaceAtEvent?: (event: PointerEvent | MouseEvent) => unknown;
  filterPickHit?: (hit: unknown) => unknown;
}

type CadViewerCtor = new (container: HTMLElement) => CadViewerInstance;

declare global {
  interface Window {
    AmpraCadViewer?: CadViewerCtor;
    CadMeasureTool?: any;
    CadDimensionsPanel?: any;
    __cadViewerImportPromise?: Promise<void>;
  }
}

/**
 * Import maps must exist before the first ES module runs (see frontend/index.html).
 * This is only a last-resort fallback when the page was opened without that map.
 */
function ensureCadImportMap() {
  if (document.getElementById("cad-viewer-importmap")) return;

  const script = document.createElement("script");
  script.type = "importmap";
  script.id = "cad-viewer-importmap";
  script.textContent = JSON.stringify({
    imports: {
      three: "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/",
    },
  });
  document.head.appendChild(script);
}

export async function loadCadViewerClass(): Promise<CadViewerCtor> {
  if (window.AmpraCadViewer) return window.AmpraCadViewer;

  if (!window.__cadViewerImportPromise) {
    window.__cadViewerImportPromise = (async () => {
      ensureCadImportMap();
      // Dynamic import respects the document import map (same path as legacy dashboard).
      await import(/* @vite-ignore */ CAD_VIEWER_MODULE_URL);
    })();
  }

  await window.__cadViewerImportPromise;

  if (!window.AmpraCadViewer) {
    throw new Error("3D viewer module failed to load");
  }

  return window.AmpraCadViewer;
}

export async function loadCadMeasureModules(): Promise<void> {
  if (window.CadMeasureTool && window.CadDimensionsPanel) return;

  const imports: Promise<void>[] = [];
  if (!window.CadMeasureTool) imports.push(import(/* @vite-ignore */ CAD_MEASURE_MODULE_URL));
  if (!window.CadDimensionsPanel) imports.push(import(/* @vite-ignore */ CAD_DIMENSIONS_PANEL_MODULE_URL));

  await Promise.all(imports);

  if (!window.CadMeasureTool || !window.CadDimensionsPanel) {
    throw new Error("CAD measurement modules failed to load");
  }
}

export function createCadViewer(container: HTMLElement): Promise<{
  ViewerClass: CadViewerCtor;
  viewer: CadViewerInstance;
}> {
  return loadCadViewerClass().then((ViewerClass) => ({
    ViewerClass,
    viewer: new ViewerClass(container),
  }));
}
