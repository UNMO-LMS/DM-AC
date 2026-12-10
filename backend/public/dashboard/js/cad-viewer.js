import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const OCCT_BASE = "/vendor/occt-import-js/";
const WORKER_URL = OCCT_BASE + "occt-import-js-worker.js";

const CAD_SECTION_CAPS_ENABLED = true;

/** Stencil helpers for section caps (three.js webgl_clipping_stencil pattern). */
function createPlaneStencilGroup(geometry, plane, renderOrder) {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshBasicMaterial();
  baseMat.depthWrite = false;
  baseMat.depthTest = false;
  baseMat.colorWrite = false;
  baseMat.stencilWrite = true;
  baseMat.stencilFunc = THREE.AlwaysStencilFunc;

  const matBack = baseMat.clone();
  matBack.side = THREE.BackSide;
  matBack.clippingPlanes = [plane];
  matBack.stencilFail = THREE.IncrementWrapStencilOp;
  matBack.stencilZFail = THREE.IncrementWrapStencilOp;
  matBack.stencilZPass = THREE.IncrementWrapStencilOp;

  const meshBack = new THREE.Mesh(geometry, matBack);
  meshBack.renderOrder = renderOrder;
  meshBack.userData.cadSectionStencil = true;
  group.add(meshBack);

  const matFront = baseMat.clone();
  matFront.side = THREE.FrontSide;
  matFront.clippingPlanes = [plane];
  matFront.stencilFail = THREE.DecrementWrapStencilOp;
  matFront.stencilZFail = THREE.DecrementWrapStencilOp;
  matFront.stencilZPass = THREE.DecrementWrapStencilOp;

  const meshFront = new THREE.Mesh(geometry, matFront);
  meshFront.renderOrder = renderOrder;
  meshFront.userData.cadSectionStencil = true;
  group.add(meshFront);

  return group;
}

function createSectionHatchTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

function geometryHasOpenEdges(geometry) {
  const index = geometry.getIndex();
  if (!index) return true;
  const arr = index.array;
  const edgeCount = new Map();
  const key = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  for (let i = 0; i < arr.length; i += 3) {
    const a = arr[i];
    const b = arr[i + 1];
    const c = arr[i + 2];
    for (const e of [key(a, b), key(b, c), key(c, a)]) {
      edgeCount.set(e, (edgeCount.get(e) || 0) + 1);
    }
  }
  for (const n of edgeCount.values()) {
    if (n !== 2) return true;
  }
  return false;
}

function buildMesh(geometryMesh, showEdges) {
  const geometry = new THREE.BufferGeometry();
  const pos = geometryMesh.attributes?.position?.array;
  if (!pos || !pos.length) {
    throw new Error("Mesh has no position data");
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (geometryMesh.attributes.normal) {
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(geometryMesh.attributes.normal.array, 3)
    );
  }
  geometry.name = geometryMesh.name || "";
  const indexArr = geometryMesh.index?.array;
  if (!indexArr || !indexArr.length) {
    throw new Error("Mesh has no index data");
  }
  const index = Uint32Array.from(indexArr);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));

  const outlineMaterial = new THREE.LineBasicMaterial({ color: 0x000000 });
  const defaultMaterial = new THREE.MeshPhongMaterial({
    color: geometryMesh.color
      ? new THREE.Color(geometryMesh.color[0], geometryMesh.color[1], geometryMesh.color[2])
      : 0x9ca3af,
    specular: 0,
  });
  const materials = [defaultMaterial];
  const edges = showEdges ? new THREE.Group() : null;

  if (geometryMesh.brep_faces && geometryMesh.brep_faces.length > 0) {
    for (const faceColor of geometryMesh.brep_faces) {
      const color = faceColor.color
        ? new THREE.Color(faceColor.color[0], faceColor.color[1], faceColor.color[2])
        : defaultMaterial.color;
      materials.push(new THREE.MeshPhongMaterial({ color, specular: 0 }));
    }
    const triangleCount = indexArr.length / 3;
    let triangleIndex = 0;
    let faceColorGroupIndex = 0;
    while (triangleIndex < triangleCount) {
      const firstIndex = triangleIndex;
      let lastIndex;
      let materialIndex;
      if (faceColorGroupIndex >= geometryMesh.brep_faces.length) {
        lastIndex = triangleCount;
        materialIndex = 0;
      } else if (triangleIndex < geometryMesh.brep_faces[faceColorGroupIndex].first) {
        lastIndex = geometryMesh.brep_faces[faceColorGroupIndex].first;
        materialIndex = 0;
      } else {
        lastIndex = geometryMesh.brep_faces[faceColorGroupIndex].last + 1;
        materialIndex = faceColorGroupIndex + 1;
        faceColorGroupIndex += 1;
      }
      geometry.addGroup(firstIndex * 3, (lastIndex - firstIndex) * 3, materialIndex);
      triangleIndex = lastIndex;

      if (edges) {
        const innerGeometry = new THREE.BufferGeometry();
        innerGeometry.setAttribute("position", geometry.attributes.position);
        if (geometryMesh.attributes.normal) {
          innerGeometry.setAttribute("normal", geometry.attributes.normal);
        }
        innerGeometry.setIndex(
          new THREE.BufferAttribute(index.slice(firstIndex * 3, lastIndex * 3), 1)
        );
        const innerEdgesGeometry = new THREE.EdgesGeometry(innerGeometry, 180);
        edges.add(new THREE.LineSegments(innerEdgesGeometry, outlineMaterial));
      }
    }
  }

  const mesh = new THREE.Mesh(geometry, materials.length > 1 ? materials : materials[0]);
  mesh.name = geometryMesh.name || "";
  if (edges) edges.renderOrder = mesh.renderOrder + 1;
  return { mesh, edges };
}

function loadOcctModule() {
  if (window.__occtModulePromise) return window.__occtModulePromise;
  window.__occtModulePromise = new Promise((resolve, reject) => {
    if (typeof window.occtimportjs === "function") {
      window
        .occtimportjs({
          locateFile: (path) => OCCT_BASE + path,
        })
        .then(resolve)
        .catch(reject);
      return;
    }
    const script = document.createElement("script");
    script.src = OCCT_BASE + "occt-import-js.js";
    script.async = true;
    script.onload = () => {
      window
        .occtimportjs({
          locateFile: (path) => OCCT_BASE + path,
        })
        .then(resolve)
        .catch(reject);
    };
    script.onerror = () => reject(new Error("Failed to load occt-import-js"));
    document.head.appendChild(script);
  });
  return window.__occtModulePromise;
}

async function parseStepInWorker(buffer, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_URL);
    let settled = false;

    const finish = (fn) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      fn();
    };

    worker.onmessage = (ev) => {
      if (ev.data && ev.data.error) {
        finish(() => reject(new Error(ev.data.error)));
        return;
      }
      finish(() => {
        if (ev.data && Array.isArray(ev.data.meshes) && ev.data.meshes.length > 0) {
          resolve(ev.data);
        } else {
          reject(new Error("STEP file produced no geometry"));
        }
      });
    };
    worker.onerror = (ev) =>
      finish(() => reject(new Error(ev.message || "Worker failed to parse STEP file")));

    if (typeof onProgress === "function") onProgress("Parsing STEP file…");
    worker.postMessage({
      format: "step",
      buffer: new Uint8Array(buffer),
      params: null,
    });
  });
}

async function parseStepOnMainThread(buffer, onProgress) {
  if (typeof onProgress === "function") onProgress("Parsing STEP file…");
  const occt = await loadOcctModule();
  const result = occt.ReadStepFile
    ? occt.ReadStepFile(new Uint8Array(buffer), null)
    : occt.ReadFile("step", new Uint8Array(buffer), null);
  if (!result || !Array.isArray(result.meshes) || result.meshes.length === 0) {
    throw new Error("STEP file produced no geometry");
  }
  return result;
}

async function parseStepFile(buffer, onProgress) {
  try {
    return await parseStepInWorker(buffer, onProgress);
  } catch (workerErr) {
    console.warn("CAD worker parse failed, using main thread:", workerErr);
    return parseStepOnMainThread(buffer, onProgress);
  }
}

function rangeKey(meshIndex, first, last) {
  return `${meshIndex}:${first}:${last}`;
}

function dedupeBrepRanges(ranges) {
  const seen = new Set();
  const out = [];
  for (const r of ranges) {
    const k = rangeKey(r.meshIndex, r.first, r.last);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

/** Match server cylindrical-face heuristic (cadDimensionExtractor.analyzeMeshGeometry). */
function estimateFaceDiameter(meshEntry, face) {
  const mesh = meshEntry?.resultMesh;
  const posArr = mesh?.attributes?.position?.array;
  const idx = mesh?.index?.array;
  if (!posArr?.length || !idx?.length || !face) return null;
  const pos = Float32Array.from(posArr);
  const triCount = idx.length / 3;
  const pts = [];
  for (let t = face.first; t <= face.last && t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const vi = idx[t * 3 + k];
      pts.push([pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]]);
    }
  }
  if (pts.length < 9) return null;
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const cz = pts.reduce((s, p) => s + p[2], 0) / pts.length;
  const dists = pts.map((p) => Math.sqrt((p[0] - cx) ** 2 + (p[1] - cy) ** 2 + (p[2] - cz) ** 2));
  const mean = dists.reduce((a, b) => a + b, 0) / dists.length;
  const variance = dists.reduce((s, d) => s + (d - mean) ** 2, 0) / dists.length;
  const cv = Math.sqrt(variance) / (mean || 1);
  if (mean > 0.5 && cv < 0.08) return mean * 2;
  return null;
}

function collectBrepRangesForGeometryHole(item, meshEntries) {
  if (!item || item.source !== "geometry") return [];
  const meta = item.meta || {};
  const ranges = [];

  if (Array.isArray(meta.faces) && meta.faces.length) {
    return dedupeBrepRanges(
      meta.faces.map((f) => ({
        meshIndex: f.meshIndex,
        first: f.first,
        last: f.last,
      }))
    );
  }

  if (meta.kind === "brep_faces") {
    ranges.push({ meshIndex: meta.meshIndex, first: meta.first, last: meta.last });
  }

  const targetD = Number(item.value);
  if (!Number.isFinite(targetD)) return dedupeBrepRanges(ranges);

  const tol = Math.max(0.15, targetD * 0.01);
  for (const entry of meshEntries) {
    const brep = entry.resultMesh?.brep_faces || [];
    for (const face of brep) {
      const estD = estimateFaceDiameter(entry, face);
      if (estD != null && Math.abs(estD - targetD) <= tol) {
        ranges.push({ meshIndex: entry.meshIndex, first: face.first, last: face.last });
      }
    }
  }
  return dedupeBrepRanges(ranges);
}

export class CadViewer {
  constructor(container) {
    this.container = container;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.modelGroup = null;
    this.wireframe = false;
    this._resizeObserver = null;
    this._animationId = null;
    this._abortController = null;
    this._meshEntries = [];
    this.highlightGroup = null;
    this._featureTriangleLookup = new Map();
    this._featurePick = null;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._hoverPickable = false;
    this._clipPlane = new THREE.Plane();
    this._section = {
      enabled: false,
      axis: "z",
      distance: 0,
      angle: 0,
      flip: false,
      hatch: true,
      color: "#A00000",
      distanceMin: -100,
      distanceMax: 100,
      capOpacity: 1,
      sweeping: false,
      sweepDir: 1,
      openMeshFallback: false,
      animToken: 0,
      stencilGroup: null,
      capMesh: null,
      hatchTexture: null,
    };
    this._sectionAnim = null;
    this._sweepRaf = null;
    this._sectionClipPlaneByObject = new WeakMap();
  }

  async loadFromUrl(url, options = {}) {
    if (this._abortController) this._abortController.abort();
    this._abortController = new AbortController();
    const signal = this._abortController.signal;

    if (options.onProgress) options.onProgress("Downloading model…");
    const res = await fetch(url, { credentials: "include", cache: "no-store", signal });
    if (!res.ok) throw new Error(`Failed to download STEP file (${res.status})`);
    const buffer = await res.arrayBuffer();
    if (signal.aborted) return;
    await this.loadFromBuffer(buffer, options);
  }

  async loadFromBuffer(buffer, options = {}) {
    const result = await parseStepFile(buffer, options.onProgress);
    if (this._abortController?.signal.aborted) return;
    this.renderMeshes(result, options);
  }

  renderMeshes(result, options = {}) {
    this._initScene();
    if (this.modelGroup) {
      this.scene.remove(this.modelGroup);
      this._disposeObject(this.modelGroup);
    }

    this.modelGroup = new THREE.Group();
    this._meshEntries = [];
    result.meshes.forEach((resultMesh, meshIndex) => {
      const { mesh, edges } = buildMesh(resultMesh, true);
      mesh.userData.cadMeshIndex = meshIndex;
      mesh.userData.cadBrepFaces = resultMesh.brep_faces || [];
      this._meshEntries.push({ mesh, resultMesh, meshIndex });
      this.modelGroup.add(mesh);
      if (edges) {
        edges.userData.cadMeshIndex = meshIndex;
        this.modelGroup.add(edges);
      }
    });
    this.scene.add(this.modelGroup);
    if (!this.highlightGroup) {
      this.highlightGroup = new THREE.Group();
      this.highlightGroup.name = "cad-highlight-overlay";
      this.scene.add(this.highlightGroup);
    }
    this.clearDimensionHighlight();
    this._fitCameraToObject(this.modelGroup);
    if (options.onProgress) options.onProgress(null);
    this.rebuildFeatureLookup(this._featurePick?.panel?.dimensions ?? null);
    this._refreshSectionDistanceRange();
    if (this._section.enabled) {
      if (CAD_SECTION_CAPS_ENABLED) this._rebuildSectionCaps();
      this._updateClipPlaneFromSection();
      this._applySectionClipping();
    }
    requestAnimationFrame(() => this.refreshLayout());
  }

  rebuildFeatureLookup(dimensions) {
    this._featureTriangleLookup.clear();
    if (!dimensions?.holes?.length || !this._meshEntries.length) return;

    for (const hole of dimensions.holes) {
      if (hole.source !== "geometry") continue;
      const ranges = collectBrepRangesForGeometryHole(hole, this._meshEntries);
      if (!ranges.length) continue;
      for (const range of ranges) {
        const triStart = range.first ?? 0;
        const triEnd = range.last ?? triStart;
        for (let t = triStart; t <= triEnd; t++) {
          this._featureTriangleLookup.set(`${range.meshIndex}:${t}`, hole.id);
        }
      }
    }
  }

  enableFeaturePicking(options = {}) {
    this._featurePick = {
      panel: options.panel || null,
      isMeasureActive: options.isMeasureActive || (() => false),
      onShowPanel: options.onShowPanel || null,
    };
    this._attachFeaturePointerHandlers();
    if (options.panel?.dimensions) {
      this.rebuildFeatureLookup(options.panel.dimensions);
    }
  }

  _isPickableMesh(obj) {
    if (!obj?.isMesh) return false;
    if (obj.userData?.cadMeasureMarker) return false;
    if (this.highlightGroup && (obj === this.highlightGroup || this.highlightGroup.children.includes(obj))) {
      return false;
    }
    return obj.userData.cadMeshIndex != null;
  }

  _pickFeatureAtEvent(event) {
    const canvas = this.renderer?.domElement;
    if (!canvas || !this.camera || !this.modelGroup) return null;

    const rect = canvas.getBoundingClientRect();
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.camera);

    const meshes = [];
    this.modelGroup.traverse((o) => {
      if (this._isPickableMesh(o)) meshes.push(o);
    });
    const hits = this._raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;

    let hit = null;
    for (let i = 0; i < hits.length; i++) {
      hit = this._filterSectionPickHit(hits[i]);
      if (hit) break;
    }
    if (!hit) return null;
    const meshIndex = hit.object.userData.cadMeshIndex;
    const faceIndex = hit.faceIndex;
    if (meshIndex == null || faceIndex == null) return null;

    const dimId = this._featureTriangleLookup.get(`${meshIndex}:${faceIndex}`);
    return dimId != null ? dimId : null;
  }

  _setCanvasCursor(pickable) {
    const canvas = this.renderer?.domElement;
    if (!canvas) return;
    if (pickable) canvas.style.cursor = "pointer";
    else if (!this._featurePick?.isMeasureActive?.()) canvas.style.cursor = "";
    else canvas.style.cursor = "crosshair";
  }

  _attachFeaturePointerHandlers() {
    const canvas = this.renderer?.domElement;
    if (!canvas || canvas.dataset.cadFeaturePickBound) return;
    canvas.dataset.cadFeaturePickBound = "1";

    let downX = 0;
    let downY = 0;

    this._onFeaturePointerDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    this._onFeaturePointerMove = (e) => {
      if (!this._featurePick || this._featurePick.isMeasureActive()) {
        this._setCanvasCursor(false);
        return;
      }
      const pickable = this._pickFeatureAtEvent(e) != null;
      if (pickable !== this._hoverPickable) {
        this._hoverPickable = pickable;
        this._setCanvasCursor(pickable);
      }
    };

    this._onFeaturePointerUp = (e) => {
      if (!this._featurePick || this._featurePick.isMeasureActive()) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;

      const dimId = this._pickFeatureAtEvent(e);
      const panel = this._featurePick.panel;
      if (!panel) return;

      if (dimId != null) {
        this._featurePick.onShowPanel?.();
        panel.selectFeatureById(dimId, { scroll: true });
      } else {
        panel.clearFeatureSelection?.();
      }
    };

    canvas.addEventListener("pointerdown", this._onFeaturePointerDown);
    canvas.addEventListener("pointermove", this._onFeaturePointerMove);
    canvas.addEventListener("pointerup", this._onFeaturePointerUp);
  }

  _detachFeaturePointerHandlers() {
    const canvas = this.renderer?.domElement;
    if (!canvas || !canvas.dataset.cadFeaturePickBound) return;
    canvas.removeEventListener("pointerdown", this._onFeaturePointerDown);
    canvas.removeEventListener("pointermove", this._onFeaturePointerMove);
    canvas.removeEventListener("pointerup", this._onFeaturePointerUp);
    delete canvas.dataset.cadFeaturePickBound;
    this._setCanvasCursor(false);
  }

  highlightFromDimensionItem(item) {
    this.clearDimensionHighlight();
    if (!item || !this.modelGroup) return;

    if (item.source === "geometry") {
      const ranges = collectBrepRangesForGeometryHole(item, this._meshEntries);
      if (ranges.length) {
        this.highlightBrepFaceRanges(ranges);
        return;
      }
    }
    if (item.meta) this.highlightFromMeta(item.meta);
  }

  highlightBrepFaceRanges(ranges) {
    this.clearDimensionHighlight();
    if (!ranges?.length || !this.modelGroup) return;

    for (const meta of ranges) {
      const entry = this._meshEntries.find((e) => e.meshIndex === meta.meshIndex);
      if (!entry) continue;
      const mesh = entry.mesh;
      const geom = mesh.geometry;
      const idx = geom.index?.array;
      const pos = geom.attributes.position;
      if (!idx || !pos) continue;

      const first = meta.first ?? 0;
      const last = meta.last ?? first;
      const hlGeom = new THREE.BufferGeometry();
      const verts = [];
      for (let t = first; t <= last; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx[t * 3 + k];
          verts.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
        }
      }
      if (!verts.length) continue;
      hlGeom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      const hlMat = new THREE.MeshBasicMaterial({
        color: 0xbf0b1b,
        transparent: true,
        opacity: 0.55,
        depthTest: true,
      });
      const hlMesh = new THREE.Mesh(hlGeom, hlMat);
      hlMesh.position.copy(mesh.position);
      hlMesh.quaternion.copy(mesh.quaternion);
      hlMesh.scale.copy(mesh.scale);
      this.highlightGroup.add(hlMesh);
    }
    if (this._section.enabled) this._applySectionClipping();
    this._render();
  }

  /** Surface pick for measurement tool (respects section clipping). */
  pickSurfaceAtEvent(event) {
    const canvas = this.renderer?.domElement;
    if (!canvas || !this.camera || !this.modelGroup) return null;

    const rect = canvas.getBoundingClientRect();
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.camera);

    const meshes = [];
    this.modelGroup.traverse((o) => {
      if (o.isMesh && !o.userData?.measureMarker && !o.userData?.cadSectionCap) meshes.push(o);
    });
    const hits = this._raycaster.intersectObjects(meshes, true);
    for (let i = 0; i < hits.length; i++) {
      const hit = this._filterSectionPickHit(hits[i]);
      if (hit) return hit;
    }
    return null;
  }

  _layoutElement() {
    return this.container?.closest?.(".cad-viewer-wrap") || this.container?.parentElement || this.container;
  }

  _measureContainer() {
    const el = this._layoutElement();
    const width = Math.max(el?.clientWidth || el?.offsetWidth || 800, 320);
    const height = Math.max(el?.clientHeight || el?.offsetHeight || 480, 400);
    return { width, height };
  }

  refreshLayout() {
    this._onResize();
    if (this.modelGroup) this._fitCameraToObject(this.modelGroup);
    this._render();
  }

  _initScene() {
    if (this.renderer) return;

    const { width, height } = this._measureContainer();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf3f4f6);

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000000);
    this.camera.position.set(500, 500, 500);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.localClippingEnabled = false;
    this.renderer.clippingPlanes = [];
    this.container.innerHTML = "";
    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    this.container.appendChild(canvas);

    this.scene.add(new THREE.AmbientLight(0x666666));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(1, 1, 1);
    this.scene.add(dirLight);
    const dirLight2 = new THREE.DirectionalLight(0xffffff, 0.35);
    dirLight2.position.set(-1, -0.5, 0.5);
    this.scene.add(dirLight2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this._resizeObserver = new ResizeObserver(() => this._onResize());
    this._resizeObserver.observe(this._layoutElement());

    const animate = () => {
      this._animationId = requestAnimationFrame(animate);
      this._tickSectionSweep();
      this._renderScene();
    };
    animate();

    if (this._featurePick) this._attachFeaturePointerHandlers();
  }

  _onResize() {
    if (!this.renderer || !this.camera) return;
    const { width, height } = this._measureContainer();
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  _render() {
    this._renderScene();
  }

  _renderScene() {
    if (!this.renderer || !this.scene || !this.camera) return;
    this.controls.update();

    if (this._section.enabled) {
      this._updateClipPlaneFromSection();
      this._applySectionClipping();
    }

    if (this._section.enabled && CAD_SECTION_CAPS_ENABLED && this._section.capMesh) {
      const showCap = this._sectionPlaneCutsModel();
      this._section.capMesh.visible = showCap && !this._section.openMeshFallback;
      if (this._section.fallbackBackGroup) {
        this._section.fallbackBackGroup.visible = Boolean(
          showCap && this._section.openMeshFallback
        );
      }

      this.renderer.clear(true, true, true);

      if (
        showCap &&
        !this._section.openMeshFallback &&
        this._section.stencilGroup
      ) {
        this._updateStencilClipPlanes();
        this.renderer.state.buffers.stencil.setTest(true);
        this.renderer.state.buffers.stencil.setMask(0xff);
        this._section.stencilGroup.visible = true;
        this._section.capMesh.visible = false;
        this.modelGroup.visible = false;
        if (this.highlightGroup) this.highlightGroup.visible = false;
        this.renderer.render(this.scene, this.camera);
        this._section.stencilGroup.visible = false;
      }

      this.modelGroup.visible = true;
      if (this.highlightGroup) this.highlightGroup.visible = true;
      if (showCap && !this._section.openMeshFallback) {
        this._section.capMesh.visible = true;
      }

      this.renderer.render(this.scene, this.camera);
      this.renderer.state.buffers.stencil.setTest(false);
      return;
    }

    this.renderer.render(this.scene, this.camera);
  }

  _fitCameraToObject(object) {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1);
    const fov = (this.camera.fov * Math.PI) / 180;
    let distance = maxDim / (2 * Math.tan(fov / 2));
    distance *= 1.6;
    this.camera.position.set(center.x + distance, center.y + distance, center.z + distance);
    this.camera.lookAt(center);
    this.controls.target.copy(center);
    this.controls.update();
  }

  resetView() {
    this.clearSection({ animate: false });
    if (this.modelGroup) this._fitCameraToObject(this.modelGroup);
  }

  fitToView() {
    this.resetView();
  }

  zoomIn() {
    if (!this.camera || !this.controls) return;
    const offset = new THREE.Vector3();
    offset.subVectors(this.camera.position, this.controls.target);
    const len = offset.length();
    if (len < 0.01) return;
    offset.multiplyScalar(0.8);
    this.camera.position.copy(this.controls.target).add(offset);
    this._render();
  }

  zoomOut() {
    if (!this.camera || !this.controls) return;
    const offset = new THREE.Vector3();
    offset.subVectors(this.camera.position, this.controls.target);
    const len = offset.length();
    if (len < 0.01) return;
    offset.multiplyScalar(1.25);
    this.camera.position.copy(this.controls.target).add(offset);
    this._render();
  }

  toggleFullscreen(wrapperEl) {
    const el = wrapperEl || this.container.closest(".cad-viewer-wrap") || this.container;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  }

  async downloadStep(url, fileName) {
    const res = await fetch(url, { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new Error("Download failed");
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName || "model.stp";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async captureThumbnail(width = 200, height = 200) {
    if (!this.modelGroup || !this.scene) return null;

    const offRenderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    offRenderer.setSize(width, height);
    offRenderer.setPixelRatio(1);

    const offScene = new THREE.Scene();
    offScene.background = new THREE.Color(0xf3f4f6);
    offScene.add(new THREE.AmbientLight(0x666666));
    const d1 = new THREE.DirectionalLight(0xffffff, 0.9);
    d1.position.set(1, 1, 1);
    offScene.add(d1);
    const d2 = new THREE.DirectionalLight(0xffffff, 0.4);
    d2.position.set(-1, 0.5, 0.5);
    offScene.add(d2);

    const group = this.modelGroup.clone(true);
    offScene.add(group);

    const offCamera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000000);
    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) {
      offRenderer.dispose();
      return null;
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1);
    const fov = (offCamera.fov * Math.PI) / 180;
    let distance = (maxDim / (2 * Math.tan(fov / 2))) * 1.6;
    offCamera.position.set(
      center.x + distance,
      center.y + distance * 0.85,
      center.z + distance * 0.65
    );
    offCamera.lookAt(center);

    offRenderer.render(offScene, offCamera);
    const blob = await new Promise((resolve) => {
      offRenderer.domElement.toBlob((b) => resolve(b), "image/png");
    });

    offRenderer.dispose();
    group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose());
      }
    });
    return blob;
  }

  clearDimensionHighlight() {
    if (!this.highlightGroup) return;
    while (this.highlightGroup.children.length) {
      const c = this.highlightGroup.children[0];
      this.highlightGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => m.dispose());
      }
    }
    if (this.modelGroup) {
      this.modelGroup.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m.emissive) m.emissive.setHex(0x000000);
        });
      });
    }
    this._render();
  }

  /** Subtle 3D highlight only — dimension values stay in the sidebar panel. */
  highlightFromMeta(meta) {
    this.clearDimensionHighlight();
    if (!meta || !this.modelGroup) return;

    const kind = meta.kind;
    if (kind === "bounding" || kind === "thickness" || kind === "product") {
      return;
    }

    if (kind === "brep_faces" && meta.meshIndex != null) {
      this.highlightBrepFaceRanges([
        { meshIndex: meta.meshIndex, first: meta.first ?? 0, last: meta.last ?? meta.first ?? 0 },
      ]);
      this.focusOnHighlight();
      return;
    } else if (kind === "hole" || kind === "radius") {
      const entry =
        this._meshEntries.find((e) => e.meshIndex === meta.meshIndex) || this._meshEntries[0];
      if (entry?.mesh) {
        const mats = Array.isArray(entry.mesh.material)
          ? entry.mesh.material
          : [entry.mesh.material];
        mats.forEach((m) => {
          if (m.emissive) m.emissive.setHex(0x991b1b);
        });
      }
      this.focusOnHighlight();
      return;
    } else if (kind === "edge_length" && meta.lengthMm) {
      const target = meta.lengthMm;
      const tol = Math.max(0.08, target * 0.008);
      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      const hlMat = new THREE.LineBasicMaterial({
        color: 0xef4444,
        linewidth: 2,
        depthTest: false,
      });
      const glowMat = new THREE.LineBasicMaterial({
        color: 0xfca5a5,
        linewidth: 1,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });

      this.modelGroup.traverse((child) => {
        if (!child.isLineSegments || !child.geometry) return;
        const pos = child.geometry.attributes.position;
        if (!pos) return;
        child.updateWorldMatrix(true, false);
        for (let i = 0; i < pos.count; i += 2) {
          vA.set(pos.getX(i), pos.getY(i), pos.getZ(i));
          vB.set(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
          child.localToWorld(vA);
          child.localToWorld(vB);
          const len = vA.distanceTo(vB);
          if (Math.abs(len - target) <= tol) {
            const arr = [vA.x, vA.y, vA.z, vB.x, vB.y, vB.z];
            const g1 = new THREE.BufferGeometry();
            g1.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
            const g2 = g1.clone();
            this.highlightGroup.add(new THREE.Line(g1, hlMat));
            this.highlightGroup.add(new THREE.Line(g2, glowMat));
          }
        }
      });
    }
    if (this._section.enabled) this._applySectionClipping();
    this._render();
    this.focusOnHighlight();
  }

  focusOnHighlight() {
    if (!this.highlightGroup?.children.length || !this.camera || !this.controls) return;
    const box = new THREE.Box3();
    this.highlightGroup.traverse((c) => {
      if (c.geometry) box.expandByObject(c);
    });
    if (box.isEmpty()) return;

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    const fov = (this.camera.fov * Math.PI) / 180;
    let distance = (maxDim / (2 * Math.tan(fov / 2))) * 2.2;

    const dir = new THREE.Vector3()
      .subVectors(this.camera.position, this.controls.target)
      .normalize();
    if (dir.lengthSq() < 0.01) dir.set(1, 1, 1).normalize();

    const targetPos = center.clone().add(dir.multiplyScalar(distance));
    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const duration = 420;
    const t0 = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(startPos, targetPos, ease);
      this.controls.target.lerpVectors(startTarget, center, ease);
      this.controls.update();
      this._render();
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /**
   * Section plane: Distance moves the plane along its normal from the model bbox center.
   * Angle (degrees) tilts the base axis normal about a fixed perpendicular axis:
   *   X → rotate around world +Y, Y → around +Z, Z → around +X.
   * Flip negates the normal (keeps the same coplanar plane, swaps visible half-space).
   */
  getSectionState() {
    const s = this._section;
    return {
      enabled: s.enabled,
      axis: s.axis,
      distance: s.distance,
      angle: s.angle,
      flip: s.flip,
      hatch: s.hatch,
      color: s.color,
      distanceMin: s.distanceMin,
      distanceMax: s.distanceMax,
      sweeping: s.sweeping,
      openMeshFallback: s.openMeshFallback,
    };
  }

  setSectionState(partial = {}, opts = {}) {
    const s = this._section;
    if (partial.axis != null) s.axis = partial.axis;
    if (partial.angle != null) s.angle = Number(partial.angle) || 0;
    if (partial.flip != null) s.flip = Boolean(partial.flip);
    if (partial.hatch != null) s.hatch = Boolean(partial.hatch);
    if (partial.color != null) s.color = partial.color;
    if (partial.distance != null) {
      if (opts.pauseSweep) this.pauseSectionSweep();
    }
    this._refreshSectionDistanceRange();
    if (partial.distance != null) {
      s.distance = THREE.MathUtils.clamp(Number(partial.distance) || 0, s.distanceMin, s.distanceMax);
    }
    if (s.enabled) {
      this._updateClipPlaneFromSection();
      if (CAD_SECTION_CAPS_ENABLED) {
        if (partial.axis != null || partial.angle != null || partial.flip != null) {
          this._rebuildSectionCaps();
        }
        this._updateCapAppearance();
        this._orientCapMesh();
      }
      this._applySectionClipping();
      if (CAD_SECTION_CAPS_ENABLED) this._updateStencilClipPlanes();
    }
    this._render();
  }

  filterPickHit(hit) {
    return this._filterSectionPickHit(hit);
  }

  enableSection(opts = {}) {
    if (!this.modelGroup) return;
    this._cancelSectionAnimation();
    this._refreshSectionDistanceRange();
    const s = this._section;
    if (s.distance === 0 && s.distanceMin !== s.distanceMax) {
      s.distance = (s.distanceMin + s.distanceMax) * 0.5;
    }
    s.enabled = true;
    s.openMeshFallback = this._detectOpenMeshesForSection();
    if (s.openMeshFallback) {
      console.warn(
        "[CadViewer] Section open-mesh fallback ACTIVE: at least one body is not watertight — stencil caps disabled; using back-face tint instead."
      );
    }
    if (CAD_SECTION_CAPS_ENABLED) {
      this._rebuildSectionCaps();
    } else {
      this._teardownSectionMeshes();
    }
    this._updateClipPlaneFromSection();
    this._applySectionClipping();

    const animate = CAD_SECTION_CAPS_ENABLED && opts.animate !== false;
    if (animate) {
      const span = Math.max(s.distanceMax - s.distanceMin, 1);
      const outside = s.distance + span * 0.35;
      this._animateSectionDistance(outside, s.distance, 720, () => {
        s.capOpacity = 1;
        this._updateCapAppearance();
        this._render();
      });
      s.capOpacity = 0.15;
      this._updateCapAppearance();
    } else {
      s.capOpacity = 1;
      this._updateCapAppearance();
      this._render();
    }
  }

  clearSection(opts = {}) {
    const animate = opts.animate !== false;
    this.pauseSectionSweep();
    this._cancelSectionAnimation();
    const s = this._section;
    if (!s.enabled) {
      this._teardownSectionMeshes();
      return;
    }
    const finish = () => {
      this._teardownSectionMeshes();
      s.enabled = false;
      s.capOpacity = 1;
      this._removeSectionClipping();
      this._render();
    };
    if (!animate) {
      finish();
      return;
    }
    const span = Math.max(s.distanceMax - s.distanceMin, 1);
    const outside = s.distance + span * 0.35;
    this._animateSectionDistance(s.distance, outside, 680, finish);
  }

  toggleSectionSweep(on) {
    const s = this._section;
    if (!s.enabled) return;
    if (on === undefined) s.sweeping = !s.sweeping;
    else s.sweeping = Boolean(on);
    if (!s.sweeping) return;
    s.sweepDir = 1;
    s._sweepLast = performance.now();
  }

  pauseSectionSweep() {
    this._section.sweeping = false;
  }

  _tickSectionSweep() {
    const s = this._section;
    if (!CAD_SECTION_CAPS_ENABLED || !s.enabled || !s.sweeping) return;
    const now = performance.now();
    const dt = Math.min((now - (s._sweepLast || now)) / 1000, 0.05);
    s._sweepLast = now;
    const span = Math.max(s.distanceMax - s.distanceMin, 1);
    const speed = span * 0.22;
    let next = s.distance + speed * dt * (s.sweepDir || 1);
    if (next >= s.distanceMax) {
      next = s.distanceMax;
      s.sweepDir = -1;
    } else if (next <= s.distanceMin) {
      next = s.distanceMin;
      s.sweepDir = 1;
    }
    s.distance = next;
    this._updateClipPlaneFromSection();
    this._applySectionClipping();
    this._orientCapMesh();
  }

  _sectionTiltAxis(axis) {
    if (axis === "x") return new THREE.Vector3(0, 1, 0);
    if (axis === "y") return new THREE.Vector3(0, 0, 1);
    return new THREE.Vector3(1, 0, 0);
  }

  _sectionBaseNormal(axis) {
    if (axis === "x") return new THREE.Vector3(1, 0, 0);
    if (axis === "y") return new THREE.Vector3(0, 1, 0);
    return new THREE.Vector3(0, 0, 1);
  }

  _sectionNormalWorld() {
    const s = this._section;
    const n = this._sectionBaseNormal(s.axis);
    n.applyAxisAngle(this._sectionTiltAxis(s.axis), THREE.MathUtils.degToRad(s.angle));
    if (s.flip) n.negate();
    return n.normalize();
  }

  _sectionBBoxCenter() {
    const box = new THREE.Box3().setFromObject(this.modelGroup);
    return box.getCenter(new THREE.Vector3());
  }

  _sectionPointOnPlane() {
    const center = this._sectionBBoxCenter();
    const normal = this._sectionNormalWorld();
    return center.clone().add(normal.multiplyScalar(this._section.distance));
  }

  _refreshSectionDistanceRange() {
    if (!this.modelGroup) return;
    const box = new THREE.Box3().setFromObject(this.modelGroup);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const normal = this._sectionNormalWorld();
    const corners = [
      new THREE.Vector3(box.min.x, box.min.y, box.min.z),
      new THREE.Vector3(box.min.x, box.min.y, box.max.z),
      new THREE.Vector3(box.min.x, box.max.y, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y, box.max.z),
      new THREE.Vector3(box.max.x, box.min.y, box.min.z),
      new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    ];
    let min = Infinity;
    let max = -Infinity;
    for (const c of corners) {
      const d = normal.dot(c.clone().sub(center));
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
    const pad = Math.max((max - min) * 0.12, 1);
    this._section.distanceMin = min - pad;
    this._section.distanceMax = max + pad;
    this._section.distance = THREE.MathUtils.clamp(this._section.distance, min, max);
  }

  _updateClipPlaneFromSection() {
    const normal = this._sectionNormalWorld();
    const point = this._sectionPointOnPlane();
    this._clipPlane.setFromNormalAndCoplanarPoint(normal, point);
  }

  _forEachDrawableMaterial(callback) {
    const visit = (obj) => {
      if (obj.isMesh || obj.isLine || obj.isLineSegments) {
        if (obj.userData?.cadSectionCap || obj.userData?.cadSectionStencil) return;
        const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
        mats.forEach(callback);
      }
    };
    if (this.modelGroup) this.modelGroup.traverse(visit);
    if (this.highlightGroup) this.highlightGroup.traverse(visit);
  }

  _worldPlaneToLocal(worldPlane, object, out) {
    out.copy(worldPlane);
    object.updateWorldMatrix(true, false);
    const inv = new THREE.Matrix4().copy(object.matrixWorld).invert();
    out.applyMatrix4(inv);
    return out;
  }

  _localClipPlaneForObject(object) {
    let local = this._sectionClipPlaneByObject.get(object);
    if (!local) {
      local = new THREE.Plane();
      this._sectionClipPlaneByObject.set(object, local);
    }
    return this._worldPlaneToLocal(this._clipPlane, object, local);
  }

  _sectionPlaneCutsModel() {
    if (!this.modelGroup) return false;
    const box = new THREE.Box3().setFromObject(this.modelGroup);
    if (box.isEmpty()) return false;
    const plane = this._clipPlane;
    const corners = [
      new THREE.Vector3(box.min.x, box.min.y, box.min.z),
      new THREE.Vector3(box.min.x, box.min.y, box.max.z),
      new THREE.Vector3(box.min.x, box.max.y, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y, box.max.z),
      new THREE.Vector3(box.max.x, box.min.y, box.min.z),
      new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    ];
    let hasPositive = false;
    let hasNegative = false;
    for (const p of corners) {
      const d = plane.distanceToPoint(p);
      if (d > 1e-3) hasPositive = true;
      if (d < -1e-3) hasNegative = true;
    }
    return hasPositive && hasNegative;
  }

  _capExtentOnPlane() {
    const box = new THREE.Box3().setFromObject(this.modelGroup);
    const normal = this._sectionNormalWorld();
    const helper =
      Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(helper, normal).normalize();
    const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    const corners = [
      new THREE.Vector3(box.min.x, box.min.y, box.min.z),
      new THREE.Vector3(box.min.x, box.min.y, box.max.z),
      new THREE.Vector3(box.min.x, box.max.y, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y, box.max.z),
      new THREE.Vector3(box.max.x, box.min.y, box.min.z),
      new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    ];
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const c of corners) {
      const u = tangent.dot(c);
      const v = bitangent.dot(c);
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const pad = 1.02;
    return {
      width: Math.max((maxU - minU) * pad, 1),
      height: Math.max((maxV - minV) * pad, 1),
    };
  }

  _applySectionClipping() {
    const enabled = Boolean(this._section.enabled);

    if (this.renderer) {
      this.renderer.localClippingEnabled = enabled;
      this.renderer.clippingPlanes = [];
    }

    const applyObject = (obj) => {
      if (!obj.isMesh && !obj.isLine && !obj.isLineSegments) return;
      if (obj.userData?.cadSectionCap || obj.userData?.cadSectionStencil) return;
      if (obj.userData?.cadSectionFallback) return;
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      if (!mats.length) return;
      if (enabled) {
        const localPlane = this._localClipPlaneForObject(obj);
        mats.forEach((m) => {
          m.clippingPlanes = [localPlane];
          m.clipIntersection = false;
          m.clipShadows = false;
          m.needsUpdate = true;
        });
      } else {
        mats.forEach((m) => {
          m.clippingPlanes = null;
          m.needsUpdate = true;
        });
      }
    };

    if (this.modelGroup) this.modelGroup.traverse(applyObject);
    if (this.highlightGroup) this.highlightGroup.traverse(applyObject);

    if (enabled && this._section.fallbackBackGroup) {
      this._section.fallbackBackGroup.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const localPlane = this._localClipPlaneForObject(obj);
        obj.material.clippingPlanes = [localPlane];
        obj.material.needsUpdate = true;
      });
    }

  }

  _updateStencilClipPlanes() {
    if (!this._section.stencilGroup) return;
    this._section.stencilGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.userData?.cadSectionStencil) return;
      const localPlane = this._localClipPlaneForObject(obj);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        m.clippingPlanes = [localPlane];
        m.needsUpdate = true;
      });
    });
  }

  _removeSectionClipping() {
    if (this.renderer) {
      this.renderer.clippingPlanes = [];
      this.renderer.localClippingEnabled = false;
    }
    this._forEachDrawableMaterial((m) => {
      m.clippingPlanes = null;
      m.needsUpdate = true;
    });
    if (this._section.fallbackBackGroup) this._section.fallbackBackGroup.visible = false;
  }

  _detectOpenMeshesForSection() {
    if (!this.modelGroup) return false;
    let open = false;
    this.modelGroup.traverse((child) => {
      if (!child.isMesh || child.userData?.cadSectionCap) return;
      if (geometryHasOpenEdges(child.geometry)) {
        open = true;
        console.warn(
          `[CadViewer] Open mesh detected (meshIndex=${child.userData.cadMeshIndex ?? "?"}, name=${child.name || "mesh"})`
        );
      }
    });
    return open;
  }

  _rebuildSectionCaps() {
    this._teardownSectionMeshes();
    if (!this.modelGroup) return;

    this._updateClipPlaneFromSection();
    const planeStub = new THREE.Plane();

    const stencilGroup = new THREE.Group();
    stencilGroup.name = "cad-section-stencil";
    let order = 0;
    this.modelGroup.traverse((child) => {
      if (!child.isMesh || !child.geometry || child.userData?.cadSectionCap) return;
      const wrapper = new THREE.Group();
      wrapper.matrixAutoUpdate = false;
      child.updateWorldMatrix(true, false);
      wrapper.matrix.copy(child.matrixWorld);
      wrapper.matrixWorldNeedsUpdate = true;
      const sub = createPlaneStencilGroup(child.geometry, planeStub, order++);
      wrapper.add(sub);
      stencilGroup.add(wrapper);
    });
    this._section.stencilGroup = stencilGroup;
    this.scene.add(stencilGroup);
    this._updateStencilClipPlanes();

    if (!this._section.hatchTexture) {
      this._section.hatchTexture = createSectionHatchTexture();
    }

    const { width, height } = this._capExtentOnPlane();
    const capMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this._section.color),
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.ReplaceStencilOp,
      stencilZFail: THREE.ReplaceStencilOp,
      stencilZPass: THREE.ReplaceStencilOp,
      transparent: false,
      opacity: 1,
      depthWrite: false,
      depthTest: true,
    });
    this._updateCapMaterialMap(capMat);

    const capGeo = new THREE.PlaneGeometry(width, height);
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.name = "cad-section-cap";
    capMesh.userData.cadSectionCap = true;
    capMesh.renderOrder = 1000;
    this._section.capMesh = capMesh;
    this._orientCapMesh();
    this.scene.add(capMesh);

    if (this._section.openMeshFallback) {
      const fb = new THREE.Group();
      fb.name = "cad-section-fallback-backs";
      this.modelGroup.traverse((child) => {
        if (!child.isMesh || !child.geometry) return;
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(this._section.color),
          side: THREE.BackSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        const m = new THREE.Mesh(child.geometry, mat);
        m.matrixAutoUpdate = false;
        child.updateWorldMatrix(true, false);
        m.matrix.copy(child.matrixWorld);
        m.matrixWorldNeedsUpdate = true;
        m.renderOrder = 999;
        m.userData.cadSectionFallback = true;
        fb.add(m);
      });
      this._section.fallbackBackGroup = fb;
      this.scene.add(fb);
    }
  }

  _updateCapMaterialMap(capMat) {
    if (!capMat) return;
    if (this._section.hatch) {
      capMat.map = this._section.hatchTexture;
      capMat.transparent = true;
    } else {
      capMat.map = null;
      capMat.transparent = false;
    }
    capMat.color.set(this._section.color);
    capMat.needsUpdate = true;
  }

  _updateCapAppearance() {
    const cap = this._section.capMesh;
    if (cap?.material) {
      cap.material.opacity = this._section.capOpacity;
      this._updateCapMaterialMap(cap.material);
    }
    if (this._section.fallbackBackGroup) {
      this._section.fallbackBackGroup.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        obj.material.color.set(this._section.color);
        obj.material.needsUpdate = true;
      });
    }
  }

  _orientCapMesh() {
    const cap = this._section.capMesh;
    if (!cap) return;
    const normal = this._sectionNormalWorld();
    const point = this._sectionPointOnPlane();
    cap.position.copy(point);
    const lookTarget = point.clone().add(normal);
    cap.lookAt(lookTarget);
    cap.updateMatrixWorld(true);
  }

  _teardownSectionMeshes() {
    const disposeGroup = (g) => {
      if (!g) return;
      this.scene.remove(g);
      this._disposeObject(g);
    };
    disposeGroup(this._section.stencilGroup);
    disposeGroup(this._section.fallbackBackGroup);
    if (this._section.capMesh) {
      this.scene.remove(this._section.capMesh);
      if (this._section.capMesh.geometry) this._section.capMesh.geometry.dispose();
      if (this._section.capMesh.material) this._section.capMesh.material.dispose();
    }
    this._section.stencilGroup = null;
    this._section.capMesh = null;
    this._section.fallbackBackGroup = null;
  }

  _cancelSectionAnimation() {
    this._section.animToken += 1;
    if (this._sectionAnim) {
      cancelAnimationFrame(this._sectionAnim);
      this._sectionAnim = null;
    }
  }

  _animateSectionDistance(from, to, durationMs, onDone) {
    this._cancelSectionAnimation();
    const token = this._section.animToken;
    const t0 = performance.now();
    const tick = (now) => {
      if (token !== this._section.animToken) return;
      const t = Math.min(1, (now - t0) / durationMs);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this._section.distance = from + (to - from) * ease;
      if (t < 0.85) {
        this._section.capOpacity = Math.min(1, 0.2 + ease * 0.9);
      } else {
        this._section.capOpacity = 1;
      }
      this._updateClipPlaneFromSection();
      this._applySectionClipping();
      this._orientCapMesh();
      this._updateCapAppearance();
      this._render();
      if (t < 1) {
        this._sectionAnim = requestAnimationFrame(tick);
      } else {
        this._sectionAnim = null;
        onDone?.();
      }
    };
    this._sectionAnim = requestAnimationFrame(tick);
  }

  _filterSectionPickHit(hit) {
    if (!hit?.object) return null;
    if (hit.object.userData?.cadSectionCap || hit.object.userData?.cadSectionStencil) return null;
    if (hit.object.userData?.cadSectionFallback) return null;
    if (!this._section.enabled) return hit;
    const d = this._clipPlane.distanceToPoint(hit.point);
    if (d < -1e-4) return null;
    return hit;
  }

  toggleWireframe() {
    this.wireframe = !this.wireframe;
    if (!this.modelGroup) return;
    this.modelGroup.traverse((child) => {
      if (child.isMesh && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          m.wireframe = this.wireframe;
        });
      }
    });
    this._render();
  }

  _disposeObject(obj) {
    obj.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose());
      }
    });
  }

  dispose() {
    this.clearSection({ animate: false });
    if (this._section.hatchTexture) {
      this._section.hatchTexture.dispose();
      this._section.hatchTexture = null;
    }
    this._detachFeaturePointerHandlers();
    this._featurePick = null;
    this._featureTriangleLookup.clear();
    if (this._abortController) this._abortController.abort();
    this._abortController = null;
    if (this._animationId) cancelAnimationFrame(this._animationId);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this.highlightGroup) this._disposeObject(this.highlightGroup);
    if (this.modelGroup) this._disposeObject(this.modelGroup);
    this._meshEntries = [];
    if (this.controls) this.controls.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.modelGroup = null;
    this.highlightGroup = null;
    this._meshEntries = [];
    if (this.container) this.container.innerHTML = "";
  }
}

window.AmpraCadViewer = CadViewer;
