# change1.ps1 - "Needs attention" ke 6 cards par Coin Rack Selector wale 3D coins (sirf frontend)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
if (-not (Test-Path (Join-Path $dir 'Coin3D.tsx'))) { throw 'Coin3D.tsx nahi mila. Script Code2 folder mein rakh kar chalayein.' }
if (Test-Path (Join-Path $dir 'coinScene.ts')) { Write-Host 'skip: change pehle se applied hai.' -ForegroundColor Yellow; return }
$files = [ordered]@{}

$files['Coin3D.tsx'] = @'
import { useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createCoinPainter, type CoinPainter } from "./coinScene";
import "./coin3d.css";

type Props = { icon: React.ElementType; color: string };

/** Coin Rack Selector wala 3D coin: chrome rim, glossy face, slot block. Card hover par coin slot se uthta hai */
export function Coin3D({ icon: Icon, color }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const svg = renderToStaticMarkup(<Icon color="#ffffff" size={256} strokeWidth={2.2} />);
    let painter: CoinPainter;
    try {
      painter = createCoinPainter(canvas, color, svg);
    } catch {
      setFailed(true);
      return;
    }
    const card = canvas.closest("a");
    const up = () => painter.setRaised(true);
    const down = () => painter.setRaised(false);
    card?.addEventListener("pointerenter", up);
    card?.addEventListener("pointerleave", down);
    card?.addEventListener("focus", up);
    card?.addEventListener("blur", down);
    return () => {
      card?.removeEventListener("pointerenter", up);
      card?.removeEventListener("pointerleave", down);
      card?.removeEventListener("focus", up);
      card?.removeEventListener("blur", down);
      painter.dispose();
    };
  }, [Icon, color]);

  if (failed) {
    return (
      <span className="coin3d coin3d-flat" style={{ backgroundColor: color }} aria-hidden="true">
        <Icon size={26} />
      </span>
    );
  }
  return <canvas ref={ref} className="coin3d" aria-hidden="true" />;
}
'@

$files['coin3d.css'] = @'
.coin3d { position: absolute; top: .25rem; right: .25rem; width: 7.5rem; height: 9.5rem; pointer-events: none; }
.coin3d-flat { top: .75rem; right: .75rem; width: 3.25rem; height: 3.25rem; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; }
'@

$files['coinScene.ts'] = @'
// Coin Rack Selector (21st.dev, @emiralbayrak038) ke scene ka chhota version.
// Sirf EK WebGL renderer: har card apne 2D canvas mein frame copy karta hai.
// @ts-ignore -- three ke types (@types/three) project mein install nahi
import * as THREE from "three";

const R = 0.95;
const RI = 0.715;
const HALF_T = 0.19;
const SINK = 0.36;
const REST_Y = R - SINK;
const LIFT = 0.72;
const PHI_REST = (40 * Math.PI) / 180;
const PHI_UP = (10 * Math.PI) / 180;
const WIDTH = 240; // 2x of css 120px
const HEIGHT = 304;

export type CoinPainter = { setRaised: (raised: boolean) => void; dispose: () => void };

type Stage = ReturnType<typeof makeStage>;
let stage: Stage | null = null;
let users = 0;

function makeEnvironment(renderer: any) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x17181b);
  const used: Array<{ dispose: () => void }> = [];
  const panel = (w: number, h: number, power: number, pos: [number, number, number], color = 0xffffff) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(0, 0, 0);
    env.add(mesh);
    used.push(geo, mat);
  };
  panel(24, 14, 6.5, [0, 14, 2]);
  panel(3, 16, 11, [-14, 3, 6], 0xfff3e6);
  panel(3, 16, 8, [14, 4, 5], 0xe6f0ff);
  panel(9, 7, 1.3, [-9, 6, 16]);
  panel(8, 6, 4.2, [8, 9, 16]);
  panel(1.1, 12, 8, [-1.5, 5, 17]);
  panel(26, 8, 2.4, [0, 7, -15]);
  panel(40, 40, 0.45, [0, -10, 0]);
  const target = pmrem.fromScene(env, 0.035);
  used.forEach((d) => d.dispose());
  pmrem.dispose();
  return target;
}

function makeRim() {
  const rc = (R + RI) / 2;
  const a = (R - RI) / 2;
  const n = 2.1;
  const points: any[] = [];
  for (let i = 0; i <= 56; i++) {
    const th = -(i / 56) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    points.push(
      new THREE.Vector2(
        rc + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n),
        HALF_T * Math.sign(s) * Math.pow(Math.abs(s), 2 / n),
      ),
    );
  }
  return new THREE.LatheGeometry(points, 96).rotateX(Math.PI / 2);
}

function makeBlock() {
  const bevel = 0.05;
  const w = 1.6;
  const d = 0.9;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -d / 2);
  shape.lineTo(w / 2, -d / 2);
  shape.lineTo(w / 2, d / 2);
  shape.lineTo(-w / 2, d / 2);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.5,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
  });
  return geo.rotateX(Math.PI / 2).translate(0, -bevel, 0); // top face y = 0
}

function makeStage() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const env = makeEnvironment(renderer);
  scene.environment = env.texture;

  const camera = new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.1, 100);
  camera.position.set(0.48, 2.8, 8);
  camera.lookAt(0, 0.77, 0);

  const rimGeo = makeRim();
  const faceGeo = new THREE.CircleGeometry(RI + 0.03, 72);
  const blockGeo = makeBlock();
  const slotGeo = new THREE.PlaneGeometry(1.3, HALF_T * 2 + 0.03).rotateX(-Math.PI / 2);

  const chrome = new THREE.MeshStandardMaterial({ color: 0xf2f3f5, metalness: 1, roughness: 0.07, envMapIntensity: 1.15 });
  const blockMat = new THREE.MeshStandardMaterial({ color: 0xc4c8ce, metalness: 0.62, roughness: 0.38 });
  const slotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const faceMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.34,
    metalness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.9,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
  });

  const block = new THREE.Mesh(blockGeo, blockMat);
  const slot = new THREE.Mesh(slotGeo, slotMat);
  slot.position.y = 0.004;
  slot.rotation.y = PHI_REST;
  const pivot = new THREE.Group();
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.z = HALF_T * 0.7;
  pivot.add(new THREE.Mesh(rimGeo, chrome), face);
  scene.add(block, slot, pivot);

  const dispose = () => {
    [rimGeo, faceGeo, blockGeo, slotGeo, chrome, blockMat, slotMat, faceMat, env].forEach((x) => x.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  };
  return { renderer, scene, camera, pivot, faceMat, slotMat, dispose };
}

/** Coin face: rang, halki roshni, do ring aur beech mein icon */
function paintFace(canvas: HTMLCanvasElement, color: string, img?: HTMLImageElement) {
  const S = canvas.width;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * 0.36, S * 0.28, S * 0.04, S * 0.5, S * 0.5, S * 0.74);
  g.addColorStop(0, "rgba(255,255,255,0.20)");
  g.addColorStop(0.55, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(0,0,0,0.30)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  for (const [width, radius, stroke] of [
    [3, 0.435, "rgba(0,0,0,0.16)"],
    [1.5, 0.425, "rgba(255,255,255,0.22)"],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!img) return;
  const size = S * 0.52;
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 4;
  ctx.drawImage(img, (S - size) / 2, (S - size) / 2, size, size);
  ctx.shadowColor = "transparent";
}

export function createCoinPainter(target: HTMLCanvasElement, color: string, iconSvg: string): CoinPainter {
  stage ??= makeStage();
  const s = stage;
  users += 1;

  target.width = WIDTH;
  target.height = HEIGHT;
  const out = target.getContext("2d")!;

  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = faceCanvas.height = 256;
  paintFace(faceCanvas, color);
  const texture = new THREE.CanvasTexture(faceCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = s.renderer.capabilities.getMaxAnisotropy();

  let lift = 0;
  let velocity = 0;
  let goal = 0;
  let raf = 0;
  let last = 0;

  const draw = () => {
    s.faceMat.map = texture;
    s.faceMat.emissiveMap = texture;
    s.slotMat.color.set(color).lerp(new THREE.Color(0xffffff), 0.35);
    s.pivot.position.set(0, REST_Y + LIFT * lift, 0.25 * lift);
    s.pivot.rotation.y = PHI_REST + (PHI_UP - PHI_REST) * lift;
    s.pivot.scale.setScalar(1 + 0.05 * lift);
    s.renderer.render(s.scene, s.camera);
    out.clearRect(0, 0, WIDTH, HEIGHT);
    out.drawImage(s.renderer.domElement, 0, 0, WIDTH, HEIGHT);
  };

  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    velocity += (95 * (goal - lift) - 13 * velocity) * dt;
    lift += velocity * dt;
    const settled = Math.abs(goal - lift) < 0.002 && Math.abs(velocity) < 0.02;
    if (settled) lift = goal;
    draw();
    raf = settled ? 0 : requestAnimationFrame(tick);
  };

  // shader compile ke baad pehla frame
  draw();
  const img = new Image();
  img.onload = () => {
    paintFace(faceCanvas, color, img);
    texture.needsUpdate = true;
    draw();
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg)}`;

  return {
    setRaised(raised) {
      goal = raised ? 1 : 0;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        lift = goal;
        draw();
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      img.onload = null;
      texture.dispose();
      users -= 1;
      if (users === 0) {
        s.dispose();
        stage = null;
      }
    },
  };
}
'@

foreach ($name in $files.Keys) {
    $path = Join-Path $dir $name
    [IO.File]::WriteAllText($path, $files[$name].Replace("`r`n", "`n") + "`n", $utf8)
    Write-Host "ok: $name"
}

if (-not (Test-Path (Join-Path $root 'node_modules/three')) -and -not (Test-Path (Join-Path $root 'frontend/node_modules/three'))) {
    Write-Host 'three install ho raha hai...'
    Push-Location $root
    npm install
    Pop-Location
}
Write-Host 'Ho gaya. Dashboard refresh karein aur kisi card par mouse le jayein.' -ForegroundColor Green