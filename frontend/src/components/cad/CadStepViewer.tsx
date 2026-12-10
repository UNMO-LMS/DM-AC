import React, { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Scissors, X } from "lucide-react";
import type { CadModel } from "../../types/cad.types";
import { cadService } from "../../api/cadService";
import { createCadViewer, loadCadMeasureModules, type CadViewerInstance } from "../../lib/loadCadViewer";

interface Props {
  itemId: number;
  model: CadModel;
  className?: string;
  autoRotate?: boolean;
  readOnly?: boolean;
  enableMeasurementPanel?: boolean;
  onThumbnailSaved?: (model: CadModel) => void;
}

export const CadStepViewer: React.FC<Props> = ({
  itemId,
  model,
  className = "",
  autoRotate = false,
  readOnly = false,
  enableMeasurementPanel = false,
  onThumbnailSaved,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<CadViewerInstance | null>(null);
  const measureToolRef = useRef<any>(null);
  const dimensionsPanelRef = useRef<any>(null);
  const [status, setStatus] = useState<string | null>("Loading 3D model…");
  const [error, setError] = useState<string | null>(null);
  const [dimensionsVisible, setDimensionsVisible] = useState(enableMeasurementPanel);
  const [, setMeasureActive] = useState(false);
  const measureActiveRef = useRef(false);
  const [sectionPanelOpen, setSectionPanelOpen] = useState(false);
  const [sectionUi, setSectionUi] = useState({
    enabled: false,
    axis: "z" as "x" | "y" | "z",
    distance: 0,
    angle: 0,
    flip: false,
    hatch: true,
    color: "#A00000",
    distanceMin: -50,
    distanceMax: 50,
    sweeping: false,
  });
  const rotateResumeTimerRef = useRef<number | null>(null);
  const thumbAttemptedRef = useRef<number | null>(null);
  const onThumbnailSavedRef = useRef(onThumbnailSaved);
  onThumbnailSavedRef.current = onThumbnailSaved;

  useEffect(() => {
    const host = canvasRef.current;
    if (!host || !model?.rawUrl) return;

    let cancelled = false;
    setError(null);
    setStatus("Loading 3D model…");
    const shouldCaptureThumb = !model.thumbnailUrl;

    (async () => {
      try {
        if (viewerRef.current) {
          viewerRef.current.dispose();
          viewerRef.current = null;
        }

        const { viewer } = await createCadViewer(host);
        if (cancelled) {
          viewer.dispose();
          return;
        }

        viewerRef.current = viewer;
        await viewer.loadFromUrl(model.rawUrl, {
          onProgress: (text) => {
            if (!cancelled) setStatus(text);
          },
        });

        // Calm auto-rotate (Job preview use-case). Pauses while user interacts.
        if (autoRotate && viewer.controls) {
          viewer.controls.autoRotate = true;
          viewer.controls.autoRotateSpeed = 1.2;

          const onStart = () => {
            if (!viewer.controls) return;
            viewer.controls.autoRotate = false;
            if (rotateResumeTimerRef.current) window.clearTimeout(rotateResumeTimerRef.current);
          };
          const onEnd = () => {
            if (!viewer.controls) return;
            if (rotateResumeTimerRef.current) window.clearTimeout(rotateResumeTimerRef.current);
            rotateResumeTimerRef.current = window.setTimeout(() => {
              if (viewerRef.current?.controls) viewerRef.current.controls.autoRotate = true;
            }, 1400);
          };

          viewer.controls.addEventListener?.("start", onStart);
          viewer.controls.addEventListener?.("end", onEnd);
        }

        if (!cancelled) {
          setStatus(null);
          requestAnimationFrame(() => viewer.refreshLayout());
          setTimeout(() => viewer.refreshLayout(), 150);
        }

        // Persist gallery preview when missing (same as legacy item-detail).
        if (!cancelled && shouldCaptureThumb && thumbAttemptedRef.current !== model.id) {
          thumbAttemptedRef.current = model.id;
          try {
            const blob = await viewer.captureThumbnail(200, 200);
            if (blob && !cancelled) {
              const res = await cadService.uploadThumbnail(itemId, model.id, blob);
              if (res.cadModel) onThumbnailSavedRef.current?.(res.cadModel);
            }
          } catch (thumbErr) {
            console.warn("CAD thumbnail capture failed:", thumbErr);
          }
        }

        if (!cancelled && enableMeasurementPanel) {
          await initializeLegacyMeasurementTools(viewer, model.id);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || "Unable to display model");
          setStatus(null);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (rotateResumeTimerRef.current) window.clearTimeout(rotateResumeTimerRef.current);
      measureToolRef.current?.dispose?.();
      dimensionsPanelRef.current = null;
      viewerRef.current?.clearSection?.({ animate: false });
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
    // intentionally omit thumbnailUrl / onThumbnailSaved — avoid remount after thumb save
  }, [itemId, model.id, model.rawUrl, autoRotate, enableMeasurementPanel]);

  useEffect(() => {
    const onResize = () => viewerRef.current?.refreshLayout();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const loadMeasurementHistory = async (modelId: number) => {
    if (!dimensionsPanelRef.current) return;
    try {
      const res = await fetch(`/api/items/${itemId}/cad-models/${modelId}/measurements`, {
        credentials: "include",
      });
      const data = await res.json();
      if (!data.ok || !data.measurements?.length) {
        dimensionsPanelRef.current.setMeasureHistory("<div style='color:#9ca3af;'>No saved measurements.</div>");
        return;
      }
      dimensionsPanelRef.current.setMeasureHistory(
        "<strong style='display:block;margin-bottom:6px;'>History</strong>" +
        data.measurements
          .map((row: any) => {
            const p1 = JSON.stringify(row.point1 || {});
            const p2 = JSON.stringify(row.point2 || {});
            return `<div class="measure-history-item" data-measure-id="${row.id}" data-point1='${p1}' data-point2='${p2}'>${Number(row.distanceMm).toFixed(2)} mm</div>`;
          })
          .join("")
      );
    } catch (err) {
      console.warn("Load measurement history failed", err);
    }
  };

  const handleMeasurementComplete = async (measurement: any) => {
    if (!dimensionsPanelRef.current) return;
    dimensionsPanelRef.current.setMeasureLive(`
        <div><strong>${measurement.distanceMm.toFixed(2)} mm</strong></div>
        <div style="margin-top:4px;">P1: ${formatPoint(measurement.point1)}</div>
        <div>P2: ${formatPoint(measurement.point2)}</div>
      `);

    // Keep measuring mode active so user can take continuous measurements without resetting
    try {
      await fetch(`/api/items/${itemId}/cad-models/${model.id}/measurements`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          point1: measurement.point1,
          point2: measurement.point2,
          distance_mm: measurement.distanceMm,
        }),
      });
      await loadMeasurementHistory(model.id);
    } catch (err) {
      console.warn("Save measurement failed", err);
    }
  };

  const toggleMeasureActive = () => {
    const tool = measureToolRef.current;
    const viewer = viewerRef.current;
    if (!tool || !viewer) return;

    const currentActive = tool.active ?? measureActiveRef.current;
    const nextActive = !currentActive;

    measureActiveRef.current = nextActive;
    setMeasureActive(nextActive);
    tool.setActive(nextActive, viewer.renderer?.domElement);

    if (dimensionsPanelRef.current) {
      dimensionsPanelRef.current.isMeasuring = nextActive;
      dimensionsPanelRef.current.activeTab = "measure";
      dimensionsPanelRef.current.render();
      if (nextActive) {
        dimensionsPanelRef.current.setMeasureLive("<div>Click two points on the model surface.</div>");
      } else {
        dimensionsPanelRef.current.setMeasureLive("<div style='color:#9ca3af;'>Measurement inactive. Click 'Start measuring' to begin.</div>");
      }
    }
  };

  const initializeLegacyMeasurementTools = async (viewer: CadViewerInstance, modelId: number) => {
    if (!sidebarRef.current || !enableMeasurementPanel) return;

    await loadCadMeasureModules();
    if (!window.CadMeasureTool || !window.CadDimensionsPanel) return;

    const tool = new window.CadMeasureTool(viewer);
    tool.onMeasurement = handleMeasurementComplete;
    tool._pick = (event: PointerEvent) => viewer.pickSurfaceAtEvent?.(event) ?? null;
    measureToolRef.current = tool;

    const panel = new window.CadDimensionsPanel({
      itemId,
      readOnly,
      root: sidebarRef.current,
      viewer,
      measureTool: tool,
      onMeasureToggle: () => toggleMeasureActive(),
    });
    dimensionsPanelRef.current = panel;

    await panel.setModel(modelId);
    panel.render();
    await loadMeasurementHistory(modelId);

    viewer.enableFeaturePicking?.({
      panel,
      isMeasureActive: () => Boolean(measureToolRef.current?.active),
      onShowPanel: () => setDimensionsVisible(true),
    });
    viewer.rebuildFeatureLookup?.(panel.dimensions);
  };

  const formatPoint = (point: { x: number; y: number; z: number }) => {
    if (!point) return "(—)";
    return `(${point.x.toFixed(2)}, ${point.y.toFixed(2)}, ${point.z.toFixed(2)})`;
  };

  const run = (fn: (v: CadViewerInstance) => void) => {
    if (viewerRef.current) fn(viewerRef.current);
  };

  const syncSectionFromViewer = () => {
    const v = viewerRef.current;
    if (!v?.getSectionState) return;
    const s = v.getSectionState();
    setSectionUi({
      enabled: s.enabled,
      axis: (s.axis as "x" | "y" | "z") || "z",
      distance: s.distance,
      angle: s.angle,
      flip: s.flip,
      hatch: s.hatch,
      color: s.color,
      distanceMin: s.distanceMin,
      distanceMax: s.distanceMax,
      sweeping: s.sweeping,
    });
  };

  const patchSection = (partial: Record<string, unknown>, opts?: { pauseSweep?: boolean }) => {
    const v = viewerRef.current;
    if (!v?.setSectionState) return;
    v.setSectionState(partial, opts);
    syncSectionFromViewer();
  };

  const openSectionPanel = () => {
    setSectionPanelOpen(true);
    const v = viewerRef.current;
    if (!v?.getSectionState) return;
    if (!v.getSectionState().enabled) {
      v.enableSection?.({ animate: false });
    }
    syncSectionFromViewer();
  };

  const closeSectionPanel = () => {
    setSectionPanelOpen(false);
    viewerRef.current?.pauseSectionSweep?.();
  };

  return (
    <div ref={wrapRef} className={`cad-viewer-layout min-h-[320px] ${className}`}>
      <div className="cad-viewer-wrap flex flex-col min-h-[320px] flex-1">
        <div className="cad-viewer-canvas-host">
          <div className="cad-viewer-toolbar">
            <ToolbarBtn label="Reset" onClick={() => run((v) => v.resetView())} />
            <ToolbarBtn label="Wireframe" onClick={() => run((v) => v.toggleWireframe())} />
            <ToolbarBtn label="+" title="Zoom in" onClick={() => run((v) => v.zoomIn())} />
            <ToolbarBtn label="−" title="Zoom out" onClick={() => run((v) => v.zoomOut())} />
            <ToolbarBtn label="Fit" onClick={() => run((v) => v.fitToView())} />
            <ToolbarBtn
              label="Section"
              title="Section / cut view (opens controls below)"
              active={sectionPanelOpen || sectionUi.enabled}
              icon={<Scissors className="w-3.5 h-3.5 shrink-0" aria-hidden />}
              onClick={() => (sectionPanelOpen ? setSectionPanelOpen(false) : openSectionPanel())}
            />
            {enableMeasurementPanel && (
              <ToolbarBtn
                label={dimensionsVisible ? "Hide panel" : "Show panel"}
                onClick={() => setDimensionsVisible((prev) => !prev)}
              />
            )}
            <ToolbarBtn label="Fullscreen" onClick={() => run((v) => v.toggleFullscreen(wrapRef.current))} />
          </div>

          {status && (
            <div className="cad-viewer-status">
              <Loader2 className="w-6 h-6 text-[#A00000] animate-spin" />
              <span>{status}</span>
            </div>
          )}

          {error && !status && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#f3f4f6]/90">
              <p className="text-sm text-red-600">Unable to display model ({error}).</p>
              <a
                href={model.rawUrl}
                className="px-4 py-2 rounded-lg bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0E1A]"
              >
                Download STEP
              </a>
            </div>
          )}

          <div ref={canvasRef} className="absolute inset-0" />

          {sectionPanelOpen && (
            <div className="cad-section-panel" role="dialog" aria-label="Section analysis">
              <div className="cad-section-panel-head">
                <span className="cad-section-panel-title">
                  <Scissors className="w-3.5 h-3.5 text-[#A00000]" aria-hidden />
                  Section
                </span>
                <button type="button" className="cad-section-icon-btn" title="Close" onClick={closeSectionPanel}>
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="cad-section-row">
                <span className="cad-section-label">Axis</span>
                <div className="cad-section-axis-group">
                  {(["x", "y", "z"] as const).map((axis) => (
                    <button
                      key={axis}
                      type="button"
                      className={`cad-section-axis-btn ${sectionUi.axis === axis ? "active" : ""}`}
                      onClick={() => patchSection({ axis })}
                    >
                      {axis.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cad-section-row">
                <label className="cad-section-label" htmlFor="cad-section-distance">
                  Distance (mm)
                </label>
                <input
                  id="cad-section-distance"
                  type="number"
                  className="cad-section-input cad-section-input-narrow"
                  value={Number(sectionUi.distance.toFixed(2))}
                  onChange={(e) => patchSection({ distance: Number(e.target.value) }, { pauseSweep: true })}
                />
              </div>
              <input
                type="range"
                className="cad-section-slider"
                min={sectionUi.distanceMin}
                max={sectionUi.distanceMax}
                step={0.1}
                value={sectionUi.distance}
                onPointerDown={() => viewerRef.current?.pauseSectionSweep?.()}
                onChange={(e) => patchSection({ distance: Number(e.target.value) }, { pauseSweep: true })}
              />

              <div className="cad-section-row">
                <label className="cad-section-label" htmlFor="cad-section-angle">Angle (°)</label>
                <input
                  id="cad-section-angle"
                  type="number"
                  className="cad-section-input cad-section-input-narrow"
                  value={sectionUi.angle}
                  onChange={(e) => patchSection({ angle: Number(e.target.value) })}
                />
              </div>

              <div className="cad-section-row cad-section-checks">
                <label className="cad-section-check">
                  <input
                    type="checkbox"
                    checked={sectionUi.flip}
                    onChange={(e) => patchSection({ flip: e.target.checked })}
                  />
                  Flip
                </label>
                <label className="cad-section-check">
                  <input
                    type="checkbox"
                    checked={sectionUi.hatch}
                    onChange={(e) => patchSection({ hatch: e.target.checked })}
                  />
                  Hatch
                </label>
                <label className="cad-section-check cad-section-color">
                  <span>Color</span>
                  <input
                    type="color"
                    value={sectionUi.color}
                    onChange={(e) => patchSection({ color: e.target.value })}
                  />
                </label>
              </div>

              <div className="cad-section-actions">
                <button
                  type="button"
                  className="cad-section-action"
                  title={sectionUi.sweeping ? "Pause sweep" : "Sweep section"}
                  onClick={() => {
                    run((v) => {
                      if (!v.getSectionState?.().enabled) v.enableSection?.({ animate: false });
                      v.toggleSectionSweep?.();
                      syncSectionFromViewer();
                    });
                  }}
                >
                  {sectionUi.sweeping ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {sectionUi.sweeping ? "Pause" : "Sweep"}
                </button>
                <button
                  type="button"
                  className="cad-section-action cad-section-action-primary"
                  onClick={() => {
                    run((v) => {
                      v.clearSection?.({ animate: true });
                      syncSectionFromViewer();
                    });
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {enableMeasurementPanel && (
        <aside
          ref={sidebarRef}
          className={`cad-dimensions-sidebar ${dimensionsVisible ? "visible" : ""}`}
          style={{ display: dimensionsVisible ? undefined : "none" }}
        />
      )}
    </div>
  );
};

function ToolbarBtn({
  label,
  title,
  onClick,
  active,
  icon,
}: {
  label: string;
  title?: string;
  onClick: () => void;
  active?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title || label}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
        active
          ? "border-[#A00000] bg-[#A00000]/10 text-[#A00000]"
          : "border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
