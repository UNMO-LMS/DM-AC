/**
 * Fusion-style dimension panel: Features, Properties, Measure + animated selection detail.
 */
export class CadDimensionsPanel {
  constructor(options = {}) {
    this.itemId = options.itemId;
    this.root = options.root;
    this.viewer = options.viewer;
    this.measureTool = options.measureTool;
    this.onMeasureToggle = options.onMeasureToggle;
    this.modelId = null;
    this.dimensions = null;
    this.activeTab = "features";
    this.selectedId = null;
    this.selectedItem = null;
    this.showAllEdges = false;
  }

  async setModel(modelId) {
    this.modelId = modelId;
    this.selectedId = null;
    this.selectedItem = null;
    this.viewer?.clearDimensionHighlight?.();
    await this.loadDimensions();
    this.render();
  }

  async loadDimensions() {
    if (!this.itemId || !this.modelId) {
      this.dimensions = null;
      return;
    }
    const res = await fetch(
      `/api/items/${this.itemId}/cad-models/${this.modelId}/dimensions`,
      { credentials: "include" }
    );
    const data = await res.json();
    this.dimensions = data.ok ? data.dimensions : null;
    this.viewer?.rebuildFeatureLookup?.(this.dimensions);
  }

  async reparse() {
    if (!this.itemId || !this.modelId) return;
    const res = await fetch(
      `/api/items/${this.itemId}/cad-models/${this.modelId}/dimensions/reparse`,
      { method: "POST", credentials: "include" }
    );
    const data = await res.json();
    if (data.ok) {
      this.dimensions = data.dimensions;
      this.viewer?.rebuildFeatureLookup?.(this.dimensions);
      this.render();
    }
  }

  inferFeatureType(item) {
    const d = this.dimensions;
    if (!d || !item) return "feature";
    if (d.holes?.some((x) => x.id === item.id)) return "hole";
    if (d.edges?.some((x) => x.id === item.id)) return "edge";
    if (d.radii?.some((x) => x.id === item.id)) return "radius";
    if (d.thickness?.some((x) => x.id === item.id)) return "thickness";
    if (d.faces?.some((x) => x.id === item.id)) return "face";
    if (item.meta?.kind === "product") return "part";
    return "feature";
  }

  featureIcon(type) {
    const map = {
      hole: "fa-circle-dot",
      edge: "fa-ruler-horizontal",
      radius: "fa-bezier-curve",
      thickness: "fa-layer-group",
      face: "fa-vector-square",
      part: "fa-cube",
      feature: "fa-crosshairs",
      property: "fa-chart-simple",
    };
    return map[type] || map.feature;
  }

  featureTitle(type) {
    const map = {
      hole: "Hole",
      edge: "Edge length",
      radius: "Radius / fillet",
      thickness: "Thickness",
      face: "Face",
      part: "Part name",
      feature: "Feature",
      property: "Property",
    };
    return map[type] || "Feature";
  }

  formatHole(item) {
    return `⌀ ${Number(item.value).toFixed(2)} ${item.unit}${item.count > 1 ? ` (${item.count}×)` : ""}`;
  }

  formatRadius(item) {
    return `R${Number(item.value).toFixed(2)} ${item.unit}${item.count > 1 ? ` (${item.count}×)` : ""}`;
  }

  formatEdge(item) {
    return `${Number(item.value).toFixed(2)} ${item.unit}${item.count > 1 ? ` (${item.count}×)` : ""}`;
  }

  primaryValue(item) {
    const type = this.inferFeatureType(item);
    if (type === "hole") return this.formatHole(item);
    if (type === "radius") return this.formatRadius(item);
    if (type === "edge") return this.formatEdge(item);
    if (type === "part") return item.featureName || "—";
    return `${Number(item.value).toFixed(2)} ${item.unit || "mm"}`;
  }

  renderSelectionDetail(item) {
    if (!item) {
      return `
        <div class="cad-dim-selection-empty">
          <i class="fa-solid fa-hand-pointer"></i>
          <p>Click a hole, edge, or radius below</p>
          <span>Details appear here · model highlights on the left</span>
        </div>`;
    }

    const type = item._selectionType || this.inferFeatureType(item);
    const icon = this.featureIcon(type);
    const title = this.featureTitle(type);
    const value = item._selectionValue || this.primaryValue(item);
    const canHighlight = item.meta && !["bounding", "product"].includes(item.meta.kind);

    return `
      <div class="cad-dim-selection-card cad-dim-selection-enter" data-cad-selection-card>
        <div class="cad-dim-selection-header">
          <span class="cad-dim-selection-icon"><i class="fa-solid ${icon}"></i></span>
          <div>
            <div class="cad-dim-selection-type">${title}</div>
            ${item.featureName && type !== "part" ? `<div class="cad-dim-selection-name">${item.featureName}</div>` : ""}
          </div>
        </div>
        <div class="cad-dim-selection-value">${value}</div>
        <div class="cad-dim-selection-meta">
          ${item.count > 1 ? `<span><strong>${item.count}</strong> occurrences</span>` : ""}
          ${item.tolerance ? `<span>Tolerance ± ${item.tolerance}</span>` : ""}
          ${item.source === "step_entity" ? `<span class="cad-dim-tag-step">STEP entity</span>` : ""}
          ${item.source === "geometry" ? `<span class="cad-dim-tag-geo">Calculated</span>` : ""}
          ${item.location ? `<span>${item.location}</span>` : ""}
        </div>
        ${canHighlight
        ? `<div class="cad-dim-selection-hint"><i class="fa-solid fa-highlighter"></i> Highlighted on model</div>`
        : `<div class="cad-dim-selection-hint muted">Summary only (no geometry highlight)</div>`
      }
      </div>`;
  }

  updateSelectionPanel() {
    const slot = this.root?.querySelector("[data-cad-selection]");
    if (!slot) return;
    slot.innerHTML = this.renderSelectionDetail(this.selectedItem);
    const card = slot.querySelector("[data-cad-selection-card]");
    if (card) {
      requestAnimationFrame(() => card.classList.add("cad-dim-selection-visible"));
    }
  }

  _applyFeatureHighlight(item) {
    if (!item) {
      this.viewer?.clearDimensionHighlight?.();
      return;
    }
    if (!item.meta || ["bounding", "product"].includes(item.meta.kind)) {
      this.viewer?.clearDimensionHighlight?.();
      return;
    }
    if (item.source === "geometry" && this.viewer?.highlightFromDimensionItem) {
      this.viewer.highlightFromDimensionItem(item);
    } else {
      this.viewer?.highlightFromMeta?.(item.meta);
    }
    this.viewer?.focusOnHighlight?.();
  }

  onSelectItem(item, options = {}) {
    this.selectedItem = item;
    this.selectedId = item?.id ?? null;

    this.root?.querySelectorAll(".cad-dim-item").forEach((el) => {
      el.classList.toggle("active", item && Number(el.dataset.dimId) === item.id);
    });
    this.root?.querySelectorAll(".cad-dim-prop-row").forEach((el) => {
      el.classList.toggle("active", item && el.dataset.propKey === item._propKey);
    });

    this.updateSelectionPanel();

    if (!item) {
      if (!options.skipClear) this.viewer?.clearDimensionHighlight?.();
      return;
    }
    this._applyFeatureHighlight(item);
  }

  selectFeatureById(id, options = {}) {
    if (id == null) {
      this.clearFeatureSelection();
      return;
    }
    const item = this._findDimById(id);
    if (!item) return;
    this.activeTab = "features";
    this.selectedItem = item;
    this.selectedId = id;
    this.render();
    if (options.scroll) {
      requestAnimationFrame(() => {
        const el = this.root?.querySelector(`[data-dim-id="${id}"]`);
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    }
    this._applyFeatureHighlight(item);
  }

  clearFeatureSelection() {
    this.selectedItem = null;
    this.selectedId = null;
    this.root?.querySelectorAll(".cad-dim-item").forEach((el) => el.classList.remove("active"));
    this.root?.querySelectorAll(".cad-dim-prop-row").forEach((el) => el.classList.remove("active"));
    this.updateSelectionPanel();
    this.viewer?.clearDimensionHighlight?.();
  }

  renderSection(title, items, formatter, category) {
    if (!items?.length) return "";
    return `
      <div class="cad-dim-section">
        <div class="cad-dim-section-title">${title}</div>
        ${items
        .map(
          (item) => `
          <div class="cad-dim-item ${this.selectedId === item.id ? "active" : ""}"
               data-dim-id="${item.id}" data-dim-category="${category}">
            <div class="cad-dim-item-value">${formatter(item)}</div>
            ${item.featureName && !item.featureName.includes("STEP") && !item.featureName.includes("geometry")
              ? `<div class="cad-dim-item-sub">${item.featureName}</div>`
              : ""}
            ${item.tolerance ? `<div class="cad-dim-item-sub">± ${item.tolerance}</div>` : ""}
            ${item.source === "geometry" ? `<div class="cad-dim-item-tag">calculated</div>` : ""}
          </div>`
        )
        .join("")}
      </div>`;
  }

  renderFeaturesTab() {
    const d = this.dimensions;
    if (!d) return `<div class="cad-dim-empty">No dimension data.</div>`;

    const warnings =
      d.warnings?.length > 0
        ? `<div class="cad-dim-warn">${d.warnings.map((w) => `<div>${w}</div>`).join("")}</div>`
        : "";

    const thickness = d.thickness?.[0];
    const thicknessBlock = thickness
      ? `<div class="cad-dim-section">
          <div class="cad-dim-section-title">THICKNESS</div>
          <div class="cad-dim-item ${this.selectedId === thickness.id ? "active" : ""}" data-dim-id="${thickness.id}" data-dim-category="thickness">
            <div class="cad-dim-item-value">${Number(thickness.value).toFixed(2)} ${thickness.unit}</div>
          </div>
        </div>`
      : "";

    const edgeLimit = 12;
    const edges = d.edges || [];
    const edgesShown = this.showAllEdges ? edges : edges.slice(0, edgeLimit);
    const edgesSection = edges.length
      ? `${this.renderSection("EDGES", edgesShown, (i) => this.formatEdge(i), "edge")}${!this.showAllEdges && edges.length > edgeLimit
        ? `<button type="button" class="cad-dim-show-more" data-cad-show-edges>Show ${edges.length - edgeLimit} more edges</button>`
        : ""
      }`
      : "";

    return `
      ${warnings}
      ${this.renderSection("HOLES", d.holes, (i) => this.formatHole(i), "hole")}
      ${edgesSection}
      ${this.renderSection("RADII", d.radii, (i) => this.formatRadius(i), "radius")}
      ${thicknessBlock}
      ${this.renderSection("PARTS", d.annotations?.filter((a) => a.meta?.kind === "product"), (i) => i.featureName || "—", "part")}
    `;
  }

  _buildPropertyRows() {
    const d = this.dimensions;
    const p = d?.properties || {};
    const rows = [];
    if (p.boundingBox) {
      const bb = p.boundingBox;
      rows.push({
        key: "overall",
        label: "Overall (W×H×D)",
        value: `${bb.width} × ${bb.height} × ${bb.depth} mm`,
        item: {
          id: -1,
          _propKey: "overall",
          _selectionType: "property",
          _selectionValue: `${bb.width} × ${bb.height} × ${bb.depth} mm`,
          featureName: "Overall size (W×H×D)",
          value: bb.width,
          unit: "mm",
          count: 1,
          source: "geometry",
          meta: { kind: "bounding" },
        },
      });
    }
    if (p.surfaceAreaMm2 != null) {
      rows.push({
        key: "area",
        label: "Surface area",
        value: `${p.surfaceAreaMm2} mm²`,
        item: {
          id: -2,
          _propKey: "area",
          _selectionType: "property",
          _selectionValue: `${p.surfaceAreaMm2} mm²`,
          featureName: "Surface area",
          value: p.surfaceAreaMm2,
          unit: "mm2",
          count: 1,
          meta: { kind: "bounding" },
        },
      });
    }
    if (p.volumeMm3 != null) {
      const estKg = ((p.volumeMm3 / 1e6) * 7.85).toFixed(2);
      rows.push({
        key: "volume",
        label: "Volume",
        value: `${p.volumeMm3} mm³`,
        item: {
          id: -3,
          _propKey: "volume",
          _selectionType: "property",
          _selectionValue: `${p.volumeMm3} mm³ (~${estKg} kg steel)`,
          featureName: "Volume",
          value: p.volumeMm3,
          unit: "mm3",
          count: 1,
          meta: { kind: "bounding" },
        },
      });
    }
    if (p.meshCount) {
      rows.push({
        key: "mesh",
        label: "Mesh bodies",
        value: String(p.meshCount),
        item: {
          id: -4,
          _propKey: "mesh",
          _selectionType: "property",
          _selectionValue: String(p.meshCount),
          featureName: "Mesh bodies",
          value: p.meshCount,
          count: 1,
          meta: { kind: "product" },
        },
      });
    }
    this._propertyRows = rows;
    return rows;
  }

  renderPropertiesTab() {
    const rows = this._buildPropertyRows();
    if (!rows.length) return `<div class="cad-dim-empty">Open a model to see properties.</div>`;

    return `
      <p class="cad-dim-panel-hint">Tap a row — details animate in the panel above.</p>
      <div class="cad-dim-props">
        ${rows
        .map(
          (r) => `
          <div class="cad-dim-prop-row ${this.selectedItem?._propKey === r.key ? "active" : ""}"
               data-prop-key="${r.key}" data-dim-selectable="1">
            <span>${r.label}</span><strong>${r.value}</strong>
          </div>`
        )
        .join("")}
      </div>
      <button type="button" class="cad-dim-reparse-btn" data-cad-reparse>Re-extract from STEP</button>
    `;
  }

  renderMeasureTab() {
    const isMeasuring = !!(this.measureTool?.active || this.isMeasuring);
    return `
      <div class="cad-dim-measure-intro">Custom point-to-point (supplemental)</div>
      <button type="button" class="cad-dim-measure-toggle ${isMeasuring ? "active" : ""}" data-cad-measure-toggle>${isMeasuring ? "Stop measuring" : "Start measuring"}</button>
      <div data-cad-measure-live class="cad-dim-measure-live">${isMeasuring ? "<div>Click two points on the model surface.</div>" : "<div style='color:#9ca3af;'>Measurement inactive. Click 'Start measuring' to begin.</div>"}</div>
      <div data-cad-measure-history class="cad-dim-measure-history"></div>
      <button type="button" class="cad-dim-clear-btn" data-cad-measure-clear>Clear</button>
    `;
  }

  bindTabBody() {
    const body = this.root.querySelector("[data-cad-dim-body]");
    if (!body) return;

    this.root.querySelectorAll(".cad-dim-item").forEach((el) => {
      el.addEventListener("click", () => {
        const id = Number(el.dataset.dimId);
        const item = this._findDimById(id);
        if (item) this.onSelectItem(item);
      });
    });

    this.root.querySelectorAll(".cad-dim-prop-row[data-dim-selectable]").forEach((el) => {
      el.addEventListener("click", () => {
        const key = el.dataset.propKey;
        const row = (this._propertyRows || []).find((r) => r.key === key);
        if (row?.item) this.onSelectItem(row.item);
      });
    });

    this.root.querySelector("[data-cad-reparse]")?.addEventListener("click", () => this.reparse());
    this.root.querySelector("[data-cad-show-edges]")?.addEventListener("click", () => {
      this.showAllEdges = true;
      const was = this.selectedId;
      body.innerHTML = this.renderFeaturesTab();
      this.bindTabBody();
      if (was) {
        const item = this._findDimById(was);
        if (item) this.onSelectItem(item);
      }
    });
    this.root.querySelector("[data-cad-measure-toggle]")?.addEventListener("click", () => {
      this.isMeasuring = !(this.measureTool?.active || this.isMeasuring);
      this.onMeasureToggle?.();
    });
    this.root.querySelector("[data-cad-measure-clear]")?.addEventListener("click", () => {
      this.measureTool?.clearAll?.();
      const live = this.root.querySelector("[data-cad-measure-live]");
      if (live) live.innerHTML = "";
    });

    // Make history entries clickable to show their points in the live area
    this.root.querySelectorAll('.measure-history-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        const target = e.currentTarget;
        try {
          const p1 = JSON.parse(target.getAttribute('data-point1') || '{}');
          const p2 = JSON.parse(target.getAttribute('data-point2') || '{}');
          this.setMeasureLive(`
            <div><strong>${target.textContent}</strong></div>
            <div style="margin-top:4px;">P1: (${Number(p1.x || 0).toFixed(2)}, ${Number(p1.y || 0).toFixed(2)}, ${Number(p1.z || 0).toFixed(2)})</div>
            <div>P2: (${Number(p2.x || 0).toFixed(2)}, ${Number(p2.y || 0).toFixed(2)}, ${Number(p2.z || 0).toFixed(2)})</div>
          `);

          // Optionally, highlight points on the model if measureTool supports show
          if (this.measureTool && typeof this.measureTool.showMeasurement === 'function') {
            this.measureTool.showMeasurement({ point1: p1, point2: p2 });
          }
        } catch (err) {
          console.warn('Invalid measurement data', err);
        }
      });
    });
  }

  render() {
    if (!this.root) return;

    this.root.innerHTML = `
      <div class="cad-dimensions-panel-inner">
        <div class="cad-dim-selection" data-cad-selection></div>
        <div class="cad-dim-tabs">
          <button type="button" class="cad-dim-tab ${this.activeTab === "features" ? "active" : ""}" data-tab="features">Features</button>
          <button type="button" class="cad-dim-tab ${this.activeTab === "properties" ? "active" : ""}" data-tab="properties">Properties</button>
          <button type="button" class="cad-dim-tab ${this.activeTab === "measure" ? "active" : ""}" data-tab="measure">Measure</button>
        </div>
        <div class="cad-dim-tab-body" data-cad-dim-body></div>
      </div>
    `;

    const body = this.root.querySelector("[data-cad-dim-body]");
    if (this.activeTab === "features") body.innerHTML = this.renderFeaturesTab();
    else if (this.activeTab === "properties") body.innerHTML = this.renderPropertiesTab();
    else body.innerHTML = this.renderMeasureTab();

    this.root.querySelectorAll(".cad-dim-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.dataset.tab;
        this.render();
        if (this.selectedItem) this.updateSelectionPanel();
      });
    });

    this.updateSelectionPanel();
    this.bindTabBody();

    if (this.selectedId) {
      const item = this._findDimById(this.selectedId) || this.selectedItem;
      if (item) {
        this.root.querySelectorAll(".cad-dim-item").forEach((el) => {
          el.classList.toggle("active", Number(el.dataset.dimId) === item.id);
        });
      }
    }
  }

  _findDimById(id) {
    const d = this.dimensions;
    if (!d) return null;
    const pools = [d.holes, d.edges, d.radii, d.faces, d.thickness, d.bounding, d.annotations];
    for (const pool of pools) {
      const hit = pool?.find((x) => x.id === id);
      if (hit) return hit;
    }
    return null;
  }

  setMeasureLive(html) {
    const live = this.root?.querySelector("[data-cad-measure-live]");
    if (live) live.innerHTML = html;
  }

  setMeasureHistory(html) {
    const hist = this.root?.querySelector("[data-cad-measure-history]");
    if (!hist) return;
    hist.innerHTML = html;

    // Attach click handlers so history items are interactive
    hist.querySelectorAll('.measure-history-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        const target = e.currentTarget;
        try {
          const p1 = JSON.parse(target.getAttribute('data-point1') || '{}');
          const p2 = JSON.parse(target.getAttribute('data-point2') || '{}');
          this.setMeasureLive(`
            <div><strong>${target.textContent}</strong></div>
            <div style="margin-top:4px;">P1: (${Number(p1.x || 0).toFixed(2)}, ${Number(p1.y || 0).toFixed(2)}, ${Number(p1.z || 0).toFixed(2)})</div>
            <div>P2: (${Number(p2.x || 0).toFixed(2)}, ${Number(p2.y || 0).toFixed(2)}, ${Number(p2.z || 0).toFixed(2)})</div>
          `);

          if (this.measureTool && typeof this.measureTool.showMeasurement === 'function') {
            this.measureTool.showMeasurement({ point1: p1, point2: p2 });
          }
        } catch (err) {
          console.warn('Invalid measurement data', err);
        }
      });
    });
  }
}

window.CadDimensionsPanel = CadDimensionsPanel;
