import * as THREE from "three";

/** Keep labels/markers readable at any model scale (screen-space). */
const MARKER_PX = 6;
// Reduce label size to lessen UI clutter
const LABEL_W_PX = 80;
const LABEL_H_PX = 20;
const ENDPOINT_LABEL_W_PX = 20;
const ENDPOINT_LABEL_H_PX = 20;

export class CadMeasureTool {
  constructor(viewer) {
    this.viewer = viewer;
    this.active = false;
    this.points = [];
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.group = new THREE.Group();
    this.group.name = "cad-measure-overlay";
    this.onMeasurement = null;
    this.onHistoryUpdate = null;
    this._boundClick = null;
    this._canvas = null;
    this._onControlsEnd = null;
  }

  setActive(on, canvas) {
    this.active = on;
    this._canvas = canvas || this.viewer?.renderer?.domElement;
    if (!this._canvas) return;

    if (on) {
      this._canvas.style.cursor = "crosshair";
      let startX = 0;
      let startY = 0;

      this._boundPointerDown = (e) => {
        startX = e.clientX;
        startY = e.clientY;
      };

      this._boundPointerUp = (e) => {
        const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
        // Only trigger click if mouse moved less than 6px (click vs camera orbit drag)
        if (dist < 6) {
          this.handleClick(e);
        }
      };

      this._canvas.addEventListener("pointerdown", this._boundPointerDown);
      this._canvas.addEventListener("pointerup", this._boundPointerUp);
      if (this.viewer?.controls) this.viewer.controls.enabled = true;
    } else {
      if (this._boundPointerDown && this._canvas) {
        this._canvas.removeEventListener("pointerdown", this._boundPointerDown);
        this._boundPointerDown = null;
      }
      if (this._boundPointerUp && this._canvas) {
        this._canvas.removeEventListener("pointerup", this._boundPointerUp);
        this._boundPointerUp = null;
      }
      if (this._canvas) this._canvas.style.cursor = "";
      this.clearPending();
    }
  }

  attachToScene() {
    if (!this.viewer?.scene) return;
    if (!this.viewer.scene.children.includes(this.group)) {
      this.viewer.scene.add(this.group);
    }
    if (!this._onControlsEnd && this.viewer.controls) {
      this._onControlsEnd = () => this._updateOverlayScales();
      this.viewer.controls.addEventListener("end", this._onControlsEnd);
    }
  }

  clearPending() {
    this.points = [];
    this._clearOverlay();
    this.viewer?._render?.();
  }

  clearAll() {
    this.clearPending();
  }

  handleClick(event) {
    if (!this.active) return;
    const hit = this._pick(event);
    if (!hit) return;

    this.points.push(hit.point.clone());
    this._addMarker(hit.point);

    if (this.points.length >= 2) {
      const p1 = this.points[0];
      const p2 = this.points[1];
      const distanceMm = p1.distanceTo(p2);
      const MIN_DISTANCE = 1e-6; // ignore essentially-zero measurements
      if (distanceMm <= MIN_DISTANCE) {
        // Points are identical or extremely close — ignore and clear the temporary markers
        this.clearPending();
        return;
      }

      this._drawDimension(p1, p2, distanceMm);
      const measurement = {
        point1: { x: p1.x, y: p1.y, z: p1.z },
        point2: { x: p2.x, y: p2.y, z: p2.z },
        distanceMm,
      };
      if (typeof this.onMeasurement === "function") {
        this.onMeasurement(measurement);
      }
      this.points = [];
    }
  }

  _pick(event) {
    const canvas = this._canvas || this.viewer?.renderer?.domElement;
    if (!canvas || !this.viewer?.camera) return null;
    const rect = canvas.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.viewer.camera);

    const meshes = [];
    if (this.viewer.modelGroup) {
      this.viewer.modelGroup.traverse((o) => {
        if (o.isMesh && !o.userData?.measureMarker) meshes.push(o);
      });
    } else if (this.viewer.scene) {
      this.viewer.scene.traverse((o) => {
        if (o.isMesh && !o.userData?.measureMarker && o !== this.group && !this.group.children.includes(o)) meshes.push(o);
      });
    }

    const hits = this.raycaster.intersectObjects(meshes, true);
    return hits[0] || null;
  }

  _worldPerPixel(atWorldPos) {
    const cam = this.viewer?.camera;
    const renderer = this.viewer?.renderer;
    if (!cam || !renderer) return 0.01;
    const h = Math.max(renderer.domElement.clientHeight || 480, 1);
    const dist = Math.max(cam.position.distanceTo(atWorldPos), 1e-6);
    const vFov = THREE.MathUtils.degToRad(cam.fov);
    const worldH = 2 * Math.tan(vFov / 2) * dist;
    return worldH / h;
  }

  _markerRadiusWorld(point) {
    return this._worldPerPixel(point) * MARKER_PX;
  }

  _addMarker(point) {
    const geo = new THREE.SphereGeometry(1, 16, 16);
    const mat = new THREE.MeshBasicMaterial({ color: 0xbf0b1b, depthTest: false });
    const sphere = new THREE.Mesh(geo, mat);
    sphere.position.copy(point);
    sphere.userData.measureMarker = true;
    sphere.userData.anchor = point.clone();
    sphere.scale.setScalar(this._markerRadiusWorld(point));
    this.group.add(sphere);
    this.attachToScene();
    this.viewer?._render?.();
  }

  _drawDimension(p1, p2, distanceMm) {
    // remove previous measurement visuals to avoid label/marker overlap
    this._clearOverlay();
    const points = [p1, p2];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0xbf0b1b, linewidth: 2, depthTest: false })
    );
    this.group.add(line);

    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const label = this._makeLabelSprite(`${distanceMm.toFixed(2)} mm`, mid);
    label.position.copy(mid);
    this.group.add(label);

    // Use simple sphere markers for endpoints (less UI clutter than boxed labels)
    this._addMarker(p1);
    this._addMarker(p2);

    this.attachToScene();
    this.viewer?._render?.();
  }

  _makeLabelSprite(text, position) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 192;
    canvas.height = 40;
    // subtle translucent background so model detail remains visible
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(191,11,27,0.9)";
    ctx.lineWidth = 1;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    ctx.fillStyle = "#111827";
    ctx.font = "bold 16px Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.userData.measureLabel = true;
    const wpp = this._worldPerPixel(position);
    sprite.scale.set(LABEL_W_PX * wpp, LABEL_H_PX * wpp, 1);
    return sprite;
  }

  _makeEndpointSprite(text, position) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 96;
    canvas.height = 40;
    // use small translucent pill-style label
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    const radius = 6;
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(canvas.width - radius, 0);
    ctx.quadraticCurveTo(canvas.width, 0, canvas.width, radius);
    ctx.lineTo(canvas.width, canvas.height - radius);
    ctx.quadraticCurveTo(canvas.width, canvas.height, canvas.width - radius, canvas.height);
    ctx.lineTo(radius, canvas.height);
    ctx.quadraticCurveTo(0, canvas.height, 0, canvas.height - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(191,11,27,0.9)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#111827";
    ctx.font = "bold 20px Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.userData.measureLabel = true;
    const wpp = this._worldPerPixel(position);
    sprite.scale.set(ENDPOINT_LABEL_W_PX * wpp, ENDPOINT_LABEL_H_PX * wpp, 1);
    return sprite;
  }

  _updateOverlayScales() {
    if (!this.group.children.length) return;
    this.group.traverse((obj) => {
      if (obj.userData.measureLabel && obj.isSprite) {
        const wpp = this._worldPerPixel(obj.position);
        obj.scale.set(LABEL_W_PX * wpp, LABEL_H_PX * wpp, 1);
      }
      if (obj.userData.measureMarker && obj.isMesh) {
        const anchor = obj.userData.anchor || obj.position;
        obj.scale.setScalar(this._markerRadiusWorld(anchor));
      }
    });
    this.viewer?._render?.();
  }

  /**
   * Programmatically show a saved measurement by drawing its endpoints, line, and label.
   * Expects an object with `point1`, `point2`, and optional `distanceMm`.
   */
  showMeasurement(measure) {
    if (!measure || !measure.point1 || !measure.point2) return;
    const p1 = new THREE.Vector3(Number(measure.point1.x || 0), Number(measure.point1.y || 0), Number(measure.point1.z || 0));
    const p2 = new THREE.Vector3(Number(measure.point2.x || 0), Number(measure.point2.y || 0), Number(measure.point2.z || 0));
    let distance = typeof measure.distanceMm === 'number' ? measure.distanceMm : p1.distanceTo(p2);
    // If points are effectively identical, nudge second point slightly so both endpoint sprites are visible
    const EPS = 1e-6;
    if (distance <= EPS) {
      p2.x += 1e-3;
      distance = p1.distanceTo(p2);
    }
    this._clearOverlay();
    this._drawDimension(p1, p2, distance);
    this.attachToScene();
    this.viewer?._render?.();
  }

  _clearOverlay() {
    while (this.group.children.length) {
      const child = this.group.children[0];
      this.group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    }
  }

  dispose() {
    this.setActive(false);
    if (this._onControlsEnd && this.viewer?.controls) {
      this.viewer.controls.removeEventListener("end", this._onControlsEnd);
      this._onControlsEnd = null;
    }
    this._clearOverlay();
    if (this.viewer?.scene) {
      this.viewer.scene.remove(this.group);
    }
  }
}

window.CadMeasureTool = CadMeasureTool;
