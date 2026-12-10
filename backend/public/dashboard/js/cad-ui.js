/**
 * Shared CAD gallery + viewer UI for item detail, jobs, and inventory modal.
 */
const API_ITEMS = "/api/items";

function ensureCadSharedStyles() {
  if (document.getElementById("cad-shared-styles")) return;
  const el = document.createElement("style");
  el.id = "cad-shared-styles";
  el.textContent = `
    .cad-modal-overlay{display:none;position:fixed;inset:0;z-index:4000;background:rgba(0,0,0,.55);align-items:center;justify-content:center;padding:24px}
    .cad-modal-dialog{background:#fff;border-radius:12px;width:min(1100px,96vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden}
    .cad-modal-header{display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid #e5e7eb}
    .cad-modal-body{padding:16px 20px;overflow:hidden;flex:1;min-height:400px;max-height:min(78vh,720px);display:flex;flex-direction:column}
    .cad-modal-close{border:none;background:none;font-size:24px;cursor:pointer;color:#6b7280}
    .cad-gallery-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
    .cad-gallery-card{border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;cursor:pointer;background:#fff}
    .cad-gallery-card:hover{border-color:#bf0b1b}
    .cad-gallery-thumb{height:120px;background:#f3f4f6;display:flex;align-items:center;justify-content:center}
    .cad-gallery-thumb img{width:100%;height:100%;object-fit:contain}
    .cad-gallery-card-body{padding:10px 12px}
    .cad-gallery-card-name{font-weight:600;font-size:13px;word-break:break-all}
    .cad-gallery-card-meta{font-size:11px;color:#6b7280;margin-top:4px}
    .cad-gallery-card-actions{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
    .cad-gallery-card-actions button{font-size:11px;padding:4px 8px;border:1px solid #e5e7eb;border-radius:6px;background:#f9fafb;cursor:pointer}
    .cad-viewer-toolbar{position:absolute;top:8px;left:8px;z-index:2;display:flex;gap:4px;flex-wrap:wrap}
    .cad-viewer-toolbar button{padding:6px 10px;font-size:12px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;cursor:pointer}
    .cad-viewer-status{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(255,255,255,.9);z-index:3}
    .cad-viewer-status.hidden{display:none}
    .cad-viewer-wrap{position:relative;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;background:#f9fafb;flex:1;min-height:0;min-width:0}
    .cad-viewer-canvas-host{width:100%;flex:1;min-height:0;position:relative;background:#f3f4f6}
    .cad-viewer-layout{display:flex;gap:12px;flex:1;min-height:0;align-items:stretch}
    .cad-dimensions-sidebar.visible{display:flex;flex-direction:column;min-height:0;max-height:100%;overflow:hidden;width:300px}
    .cad-dim-selection{flex-shrink:0;padding:12px;background:linear-gradient(145deg,#fff,#fef2f2);border-bottom:1px solid #fecaca}
    .cad-dim-selection-card{opacity:0;transform:translateY(10px);transition:opacity .32s ease,transform .32s cubic-bezier(.22,1,.36,1)}
    .cad-dim-selection-card.cad-dim-selection-visible{opacity:1;transform:translateY(0)}
    .cad-dim-selection-value{font-size:22px;font-weight:700;color:#111827}
    .cad-dim-selection-icon{width:36px;height:36px;border-radius:10px;background:#bf0b1b;color:#fff;display:flex;align-items:center;justify-content:center}
    .cad-dimensions-panel-inner{display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden}
    .cad-dim-tab-body{flex:1;min-height:0;overflow-y:auto}
    .cad-upload-zone{border:2px dashed #d1d5db;border-radius:10px;padding:24px;text-align:center;cursor:pointer;background:#fafafa}
    .cad-upload-zone.dragover{border-color:#bf0b1b;background:#fef2f2}
    .item-cad-badge{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#bf0b1b;margin-top:4px;cursor:pointer;font-weight:500}
    .item-cad-thumb-btn{width:36px;height:36px;border-radius:8px;border:1px solid #e5e7eb;overflow:hidden;cursor:pointer;flex-shrink:0;background:#f3f4f6;display:flex;align-items:center;justify-content:center;margin-left:6px}
    .item-cad-thumb-btn img{width:100%;height:100%;object-fit:contain}
  `;
  document.head.appendChild(el);
}

async function ensureViewerModules() {
  ensureCadSharedStyles();
  if (!document.getElementById("cad-viewer-importmap")) {
    throw new Error("3D viewer import map missing — reload the dashboard");
  }
  if (!window.AmpraCadViewer) {
    await import("/dashboard/js/cad-viewer.js?v=7");
  }
  if (!window.CadMeasureTool) {
    await import("/dashboard/js/cad-measure.js?v=4");
  }
  if (!window.CadDimensionsPanel) {
    await import("/dashboard/js/cad-dimensions-panel.js?v=4");
  }
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function formatPoint(p) {
  if (!p) return "—";
  return `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
}

export class CadUiSession {
  constructor(options = {}) {
    this.itemId = options.itemId;
    this.readOnly = !!options.readOnly;
    this.root = options.root;
    this.viewerInstance = null;
    this.measureTool = null;
    this.models = options.models || [];
    this.selectedModel = null;
    this.measureActive = false;
    this.dimensionsPanel = null;
  }

  async loadModels() {
    const res = await fetch(`${API_ITEMS}/${this.itemId}/cad-models`, { credentials: "include" });
    const data = await res.json();
    this.models = data.ok ? data.cadModels || [] : [];
    return this.models;
  }

  renderGalleryOnly() {
    if (!this.root) return;
    this.root.innerHTML = `
      <div class="cad-gallery-grid" data-cad-gallery></div>
    `;
    this._renderGalleryGrid(this.root.querySelector("[data-cad-gallery]"));
  }

  renderFullLayout() {
    if (!this.root) return;
    const uploadBlock = this.readOnly
      ? `<p class="cad-readonly-hint" style="font-size:13px;color:#6b7280;margin:0 0 12px;">View only — upload models on the Item detail → 3D Model tab.</p>`
      : `
      <div class="cad-upload-zone" data-cad-upload style="margin-bottom:12px;">
        <i class="fa-solid fa-cloud-arrow-up"></i>
        <div>Drag & drop STEP files or click to add</div>
        <div class="cad-upload-hint">.step / .stp only</div>
      </div>
      <input type="file" accept=".step,.stp" data-cad-file style="display:none;" />
    `;

    this.root.innerHTML = `
      ${uploadBlock}
      <div class="cad-gallery-section" data-cad-gallery-section>
        <div class="cad-gallery-grid" data-cad-gallery></div>
      </div>
      <div class="cad-viewer-panel" data-cad-viewer-panel style="display:none;flex:1;min-height:0;flex-direction:column;">
        <div class="cad-model-header" style="margin:0 0 8px;flex-shrink:0;">
          <div data-cad-viewer-title><strong>Viewer</strong></div>
          <button type="button" class="bom-btn bom-btn-secondary" data-cad-back>Gallery</button>
        </div>
        <div class="cad-viewer-layout" style="display:flex;gap:12px;flex:1;min-height:0;height:min(65vh,560px);">
          <div class="cad-viewer-wrap" style="flex:1;position:relative;min-height:0;min-width:0;">
            <div class="cad-viewer-toolbar" data-cad-toolbar></div>
            <div class="cad-viewer-status hidden" data-cad-status><span data-cad-status-text>Loading…</span></div>
            <div class="cad-viewer-canvas-host" data-cad-canvas style="width:100%;height:100%;min-height:400px;"></div>
          </div>
          <aside class="cad-dimensions-sidebar visible" data-cad-dimensions-sidebar style="width:260px;flex-shrink:0;"></aside>
        </div>
      </div>
    `;

    if (!this.readOnly) this._bindUpload();
    this.root.querySelector("[data-cad-back]")?.addEventListener("click", () => this.showGallery());
    this._renderGalleryGrid(this.root.querySelector("[data-cad-gallery]"));
  }

  _bindUpload() {
    const zone = this.root.querySelector("[data-cad-upload]");
    const input = this.root.querySelector("[data-cad-file]");
    const open = () => input?.click();
    if (zone) {
      zone.onclick = open;
      zone.ondragover = (e) => { e.preventDefault(); zone.classList.add("dragover"); };
      zone.ondragleave = () => zone.classList.remove("dragover");
      zone.ondrop = (e) => {
        e.preventDefault();
        zone.classList.remove("dragover");
        const f = e.dataTransfer?.files?.[0];
        if (f) this.uploadFile(f);
      };
    }
    if (input) {
      input.onchange = () => {
        const f = input.files?.[0];
        if (f) this.uploadFile(f);
        input.value = "";
      };
    }
  }

  async uploadFile(file, replaceModelId = null) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (ext !== "step" && ext !== "stp") {
      if (window.Swal) Swal.fire("Invalid file", "Only STEP files allowed.", "error");
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    const url = replaceModelId
      ? `${API_ITEMS}/${this.itemId}/cad-models/${replaceModelId}`
      : `${API_ITEMS}/${this.itemId}/cad-models`;
    const res = await fetch(url, {
      method: replaceModelId ? "PUT" : "POST",
      credentials: "include",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.message || "Upload failed");
    await this.loadModels();
    this._renderGalleryGrid(this.root.querySelector("[data-cad-gallery]"));
  }

  _renderGalleryGrid(grid) {
    if (!grid) return;
    if (!this.models.length) {
      grid.innerHTML = '<div class="item-detail-empty" style="grid-column:1/-1;">No 3D models for this item.</div>';
      return;
    }
    grid.innerHTML = this.models
      .map((m) => {
        const thumb = m.thumbnailUrl
          ? `<img src="${m.thumbnailUrl}" alt="" loading="lazy" />`
          : '<i class="fa-solid fa-cube cad-thumb-placeholder"></i>';
        const dateStr = m.uploadedAt && window.formatDateTime
          ? window.formatDateTime(new Date(m.uploadedAt))
          : "—";
        const actions = this.readOnly
          ? `<button type="button" data-action="view">View</button>`
          : `<button type="button" data-action="view">View</button>
             <button type="button" data-action="replace">Replace</button>
             <button type="button" data-action="delete">Delete</button>`;
        return `
          <div class="cad-gallery-card" data-model-id="${m.id}">
            <div class="cad-gallery-thumb">${thumb}</div>
            <div class="cad-gallery-card-body">
              <div class="cad-gallery-card-name">${m.fileName}</div>
              <div class="cad-gallery-card-meta">${dateStr}<br>${formatBytes(m.fileSize)}</div>
              <div class="cad-gallery-card-actions">${actions}</div>
            </div>
          </div>`;
      })
      .join("");

    grid.querySelectorAll(".cad-gallery-card").forEach((card) => {
      const id = Number(card.dataset.modelId);
      const model = this.models.find((m) => m.id === id);
      card.querySelector('[data-action="view"]')?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openViewer(model);
      });
      card.querySelector('[data-action="replace"]')?.addEventListener("click", (e) => {
        e.stopPropagation();
        const input = this.root.querySelector("[data-cad-file]");
        if (input) {
          input.onchange = () => {
            const f = input.files?.[0];
            if (f) this.uploadFile(f, id);
            input.value = "";
          };
          input.click();
        }
      });
      card.querySelector('[data-action="delete"]')?.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!window.Swal || !(await Swal.fire({ title: "Delete model?", icon: "warning", showCancelButton: true })).isConfirmed) return;
        await fetch(`${API_ITEMS}/${this.itemId}/cad-models/${id}`, { method: "DELETE", credentials: "include" });
        await this.loadModels();
        this._renderGalleryGrid(grid);
      });
      card.addEventListener("click", () => this.openViewer(model));
    });
  }

  showGallery() {
    if (this.viewerInstance) {
      this.viewerInstance.dispose();
      this.viewerInstance = null;
    }
    if (this.measureTool) {
      this.measureTool.dispose();
      this.measureTool = null;
    }
    this.dimensionsPanel = null;
    this.root.querySelector("[data-cad-gallery-section]")?.style && (this.root.querySelector("[data-cad-gallery-section]").style.display = "");
    const panel = this.root.querySelector("[data-cad-viewer-panel]");
    if (panel) panel.style.display = "none";
  }

  async openViewer(model) {
    if (!model) return;
    await ensureViewerModules();
    this.selectedModel = model;
    this.root.querySelector("[data-cad-gallery-section]")?.style && (this.root.querySelector("[data-cad-gallery-section]").style.display = "none");
    const panel = this.root.querySelector("[data-cad-viewer-panel]");
    if (panel) panel.style.display = "flex";
    panel.style.flexDirection = "column";

    const title = this.root.querySelector("[data-cad-viewer-title]");
    if (title) title.innerHTML = `<strong>${model.fileName}</strong>`;

    const canvas = this.root.querySelector("[data-cad-canvas]");
    const statusEl = this.root.querySelector("[data-cad-status]");
    const statusText = this.root.querySelector("[data-cad-status-text]");
    const wrap = this.root.querySelector(".cad-viewer-wrap");
    const dimSidebar = this.root.querySelector("[data-cad-dimensions-sidebar]");

    if (this.viewerInstance) this.viewerInstance.dispose();
    this.viewerInstance = new window.AmpraCadViewer(canvas);

    const toolbar = this.root.querySelector("[data-cad-toolbar]");
    if (toolbar) {
      toolbar.innerHTML = `
        <button type="button" data-t="reset">Reset</button>
        <button type="button" data-t="wire">Wire</button>
        <button type="button" data-t="zin">+</button>
        <button type="button" data-t="zout">−</button>
        <button type="button" data-t="fit">Fit</button>
        <button type="button" data-t="dims">Dimensions</button>
        <button type="button" data-t="dl">Download</button>
        <button type="button" data-t="fs">Fullscreen</button>
      `;
      const v = this.viewerInstance;
      toolbar.querySelector('[data-t="reset"]').onclick = () => v.resetView();
      toolbar.querySelector('[data-t="wire"]').onclick = () => v.toggleWireframe();
      toolbar.querySelector('[data-t="zin"]').onclick = () => v.zoomIn();
      toolbar.querySelector('[data-t="zout"]').onclick = () => v.zoomOut();
      toolbar.querySelector('[data-t="fit"]').onclick = () => v.fitToView();
      toolbar.querySelector('[data-t="dl"]').onclick = () => v.downloadStep(model.rawUrl, model.fileName);
      toolbar.querySelector('[data-t="fs"]').onclick = () => v.toggleFullscreen(wrap);
      toolbar.querySelector('[data-t="dims"]').onclick = () => {
        dimSidebar?.classList.toggle("visible");
      };
    }

    if (dimSidebar) {
      this.dimensionsPanel = new window.CadDimensionsPanel({
        itemId: this.itemId,
        root: dimSidebar,
        viewer: this.viewerInstance,
        measureTool: this.measureTool,
        onMeasureToggle: () => this.toggleMeasureFromPanel(),
      });
    }

    const setStatus = (t) => {
      if (!statusEl || !statusText) return;
      if (!t) { statusEl.classList.add("hidden"); return; }
      statusEl.classList.remove("hidden");
      statusText.textContent = t;
    };

    try {
      setStatus("Loading…");
      await this.viewerInstance.loadFromUrl(model.rawUrl, { onProgress: setStatus });
      setStatus(null);
      this.viewerInstance?.clearDimensionHighlight?.();
      requestAnimationFrame(() => {
        this.viewerInstance?.refreshLayout?.();
        setTimeout(() => this.viewerInstance?.refreshLayout?.(), 150);
      });
      if (this.dimensionsPanel) {
        this.dimensionsPanel.viewer = this.viewerInstance;
        await this.dimensionsPanel.setModel(model.id);
      }
      await this.loadMeasurementHistory(model);
    } catch (err) {
      setStatus(err.message || "Load failed");
    }
  }

  async toggleMeasureFromPanel() {
    await ensureViewerModules();
    if (!this.measureTool) {
      this.measureTool = new window.CadMeasureTool(this.viewerInstance);
      this.measureTool.onMeasurement = (m) => this.onMeasurementComplete(m);
      if (this.dimensionsPanel) this.dimensionsPanel.measureTool = this.measureTool;
    }
    this.measureActive = !this.measureActive;
    this.measureTool.setActive(this.measureActive, this.viewerInstance.renderer?.domElement);
    if (this.dimensionsPanel) {
      this.dimensionsPanel.isMeasuring = this.measureActive;
      this.dimensionsPanel.activeTab = "measure";
      this.dimensionsPanel.render();
      if (this.measureActive) {
        this.dimensionsPanel.setMeasureLive("<div>Click two points on the model surface.</div>");
      } else {
        this.dimensionsPanel.setMeasureLive("<div style='color:#9ca3af;'>Measurement inactive. Click 'Start measuring' to begin.</div>");
      }
    }
  }

  async onMeasurementComplete(m) {
    this.dimensionsPanel?.setMeasureLive(`
        <div><strong>${m.distanceMm.toFixed(2)} mm</strong></div>
        <div style="margin-top:4px;">P1: ${formatPoint(m.point1)}</div>
        <div>P2: ${formatPoint(m.point2)}</div>
      `);
    if (!this.selectedModel) return;
    try {
      await fetch(
        `${API_ITEMS}/${this.itemId}/cad-models/${this.selectedModel.id}/measurements`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            point1: m.point1,
            point2: m.point2,
            distance_mm: m.distanceMm,
          }),
        }
      );
      await this.loadMeasurementHistory(this.selectedModel);
    } catch (e) {
      console.warn("Save measurement failed", e);
    }
  }

  async loadMeasurementHistory(model) {
    if (!model) return;
    const res = await fetch(
      `${API_ITEMS}/${this.itemId}/cad-models/${model.id}/measurements`,
      { credentials: "include" }
    );
    const data = await res.json();
    if (!data.ok || !data.measurements?.length) {
      this.dimensionsPanel?.setMeasureHistory("<div style='color:#9ca3af;'>No saved measurements.</div>");
      return;
    }
    this.dimensionsPanel?.setMeasureHistory(
      "<strong style='display:block;margin-bottom:6px;'>History</strong>" +
      data.measurements
        .map((row) => {
          const p1 = JSON.stringify(row.point1 || {});
          const p2 = JSON.stringify(row.point2 || {});
          return `<div class="measure-history-item" data-measure-id="${row.id}" data-point1='${p1}' data-point2='${p2}'>${Number(row.distanceMm).toFixed(2)} mm</div>`;
        })
        .join("")
    );
  }

  dispose() {
    if (this.viewerInstance) this.viewerInstance.dispose();
    if (this.measureTool) this.measureTool.dispose();
    this.viewerInstance = null;
    this.measureTool = null;
  }
}

export async function openItemCadModal(itemId, itemName) {
  await ensureViewerModules();
  let overlay = document.getElementById("cadModalOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "cadModalOverlay";
    overlay.className = "cad-modal-overlay";
    overlay.innerHTML = `
      <div class="cad-modal-dialog">
        <div class="cad-modal-header">
          <strong data-cad-modal-title>3D Models</strong>
          <button type="button" class="cad-modal-close" data-cad-modal-close>&times;</button>
        </div>
        <div class="cad-modal-body" data-cad-modal-body></div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector("[data-cad-modal-close]").onclick = () => closeItemCadModal();
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeItemCadModal();
    });
  }
  overlay.style.display = "flex";
  const title = overlay.querySelector("[data-cad-modal-title]");
  if (title) title.textContent = itemName ? `3D Models — ${itemName}` : "3D Models";
  const body = overlay.querySelector("[data-cad-modal-body]");
  const session = new CadUiSession({ itemId, readOnly: false, root: body });
  window.__cadModalSession = session;
  await session.loadModels();
  session.renderFullLayout();
}

export function closeItemCadModal() {
  const overlay = document.getElementById("cadModalOverlay");
  if (window.__cadModalSession) {
    window.__cadModalSession.dispose();
    window.__cadModalSession = null;
  }
  if (overlay) overlay.style.display = "none";
}

export async function renderJobCadTab(container, jobId) {
  container.innerHTML = '<div class="item-detail-loading">Loading 3D models for job…</div>';
  const res = await fetch(`/api/jobs/${jobId}/cad-models`, { credentials: "include" });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    container.innerHTML = `<div class="item-detail-empty">Could not load job 3D models.</div>`;
    return;
  }
  if (!data.items?.length) {
    container.innerHTML = `
      <div class="item-detail-empty" style="padding:32px;text-align:center;">
        <i class="fa-solid fa-cube" style="font-size:40px;color:#9ca3af;margin-bottom:12px;"></i>
        <p>No 3D models linked to items in this job.</p>
        <p style="font-size:13px;color:#6b7280;">Upload STEP files on each Item's 3D Model tab.</p>
      </div>`;
    return;
  }

  container.innerHTML = `
    <p style="font-size:13px;color:#6b7280;margin:0 0 16px;">View only. Upload models from Item detail → 3D Model.</p>
    <div data-job-cad-list></div>
  `;
  const list = container.querySelector("[data-job-cad-list]");

  for (const block of data.items) {
    const section = document.createElement("div");
    section.className = "cad-job-item-block";
    section.style.cssText = "margin-bottom:24px;padding:16px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;";
    const qty = block.quantity != null ? ` · Qty ${block.quantity}` : "";
    section.innerHTML = `
      <div style="font-weight:600;margin-bottom:4px;">${block.itemName}
        <span style="color:#6b7280;font-weight:400;">(${block.itemCode})${qty}</span>
      </div>
      ${block.isFinishedGood ? '<div style="font-size:11px;color:#bf0b1b;margin-bottom:8px;">Finished good</div>' : ""}
      <div data-job-cad-root></div>
    `;
    list.appendChild(section);

    const root = section.querySelector("[data-job-cad-root]");
    const session = new CadUiSession({
      itemId: block.itemId,
      readOnly: true,
      root,
      models: block.cadModels || [],
    });
    session.renderFullLayout();
  }
}

window.AmpraCadUi = {
  CadUiSession,
  openItemCadModal,
  closeItemCadModal,
  renderJobCadTab,
};
