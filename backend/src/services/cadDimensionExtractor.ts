import fs from "fs";

export type ExtractedDimensionRow = {
  type:
    | "hole"
    | "edge"
    | "radius"
    | "face"
    | "thickness"
    | "bounding"
    | "material"
    | "volume"
    | "area"
    | "annotation";
  value: number;
  unit: string;
  count: number;
  location?: string | null;
  tolerance?: string | null;
  featureName?: string | null;
  source: "step_entity" | "geometry";
  meta?: Record<string, unknown> | null;
};

export type DimensionExtractionResult = {
  rows: ExtractedDimensionRow[];
  warnings: string[];
  properties: {
    boundingBox: { width: number; height: number; depth: number } | null;
    surfaceAreaMm2: number | null;
    volumeMm3: number | null;
    meshCount: number;
    units: string;
  };
};

type OcctMesh = {
  name?: string;
  attributes?: { position?: { array: number[] } };
  index?: { array: number[] };
  brep_faces?: { first: number; last: number; color?: number[] | null }[];
};

function roundMm(n: number, decimals = 2): number {
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
}

function clusterValues(
  values: number[],
  relTol = 0.005,
  absTol = 0.05
): { value: number; count: number }[] {
  const sorted = [...values].sort((a, b) => a - b);
  const clusters: { value: number; count: number }[] = [];
  for (const v of sorted) {
    const existing = clusters.find((c) => {
      const tol = Math.max(absTol, c.value * relTol);
      return Math.abs(c.value - v) <= tol;
    });
    if (existing) {
      existing.count += 1;
      existing.value = (existing.value * (existing.count - 1) + v) / existing.count;
    } else {
      clusters.push({ value: v, count: 1 });
    }
  }
  return clusters.sort((a, b) => b.value - a.value);
}

/** Parse STEP ASCII for circles, cylinders, products, and unit context. */
export function parseStepTextEntities(stepText: string): {
  holes: { diameter: number; featureName?: string }[];
  radii: { radius: number; featureName?: string }[];
  products: string[];
  lengthUnitMm: number;
} {
  const holes: { diameter: number; featureName?: string }[] = [];
  const radii: { radius: number; featureName?: string }[] = [];
  const products: string[] = [];

  let lengthUnitMm = 1;
  if (/SI_UNIT\(\.MILLI\./i.test(stepText)) lengthUnitMm = 1;
  else if (/SI_UNIT\(\.METRE\./i.test(stepText) && !/\.MILLI\./i.test(stepText)) {
    lengthUnitMm = 1000;
  }

  const circleRe = /CIRCLE\s*\(\s*'[^']*'\s*,\s*#[^,]+,\s*([0-9.Ee+-]+)\s*\)/gi;
  let m: RegExpExecArray | null;
  while ((m = circleRe.exec(stepText)) !== null) {
    const r = parseFloat(m[1]) * lengthUnitMm;
    if (r > 0 && Number.isFinite(r)) {
      holes.push({ diameter: roundMm(r * 2) });
      radii.push({ radius: roundMm(r) });
    }
  }

  const cylRe = /CYLINDRICAL_SURFACE\s*\(\s*'[^']*'\s*,\s*#[^,]+,\s*([0-9.Ee+-]+)\s*\)/gi;
  while ((m = cylRe.exec(stepText)) !== null) {
    const r = parseFloat(m[1]) * lengthUnitMm;
    if (r > 0 && Number.isFinite(r)) {
      holes.push({ diameter: roundMm(r * 2) });
    }
  }

  const torRe = /TOROIDAL_SURFACE\s*\(\s*'[^']*'\s*,\s*#[^,]+,\s*([0-9.Ee+-]+)\s*,\s*([0-9.Ee+-]+)\s*\)/gi;
  while ((m = torRe.exec(stepText)) !== null) {
    const minor = parseFloat(m[2]) * lengthUnitMm;
    if (minor > 0 && Number.isFinite(minor)) {
      radii.push({ radius: roundMm(minor) });
    }
  }

  const prodRe = /PRODUCT\s*\(\s*'([^']*)'\s*,\s*'([^']*)'/gi;
  while ((m = prodRe.exec(stepText)) !== null) {
    const name = (m[2] || m[1] || "").trim();
    if (name && !name.toLowerCase().includes("open cascade step translator")) {
      products.push(name);
    }
  }

  return { holes, radii, products, lengthUnitMm };
}

function getPositions(mesh: OcctMesh): Float32Array | null {
  const arr = mesh.attributes?.position?.array;
  if (!arr?.length) return null;
  return Float32Array.from(arr);
}

function triangleArea(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const cxp = aby * acz - abz * acy;
  const cyp = abz * acx - abx * acz;
  const czp = abx * acy - aby * acx;
  return 0.5 * Math.sqrt(cxp * cxp + cyp * cyp + czp * czp);
}

function signedTriangleVolume(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  return (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
}

function analyzeMeshGeometry(meshes: OcctMesh[]): {
  boundingBox: { width: number; height: number; depth: number };
  edgeLengths: number[];
  cylindricalFaces: { radius: number; meshIndex: number; first: number; last: number }[];
  surfaceArea: number;
  volume: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  const edgeLengths: number[] = [];
  const cylindricalFaces: { radius: number; meshIndex: number; first: number; last: number }[] = [];
  let surfaceArea = 0;
  let volume = 0;

  meshes.forEach((mesh, meshIndex) => {
    const pos = getPositions(mesh);
    const idx = mesh.index?.array;
    if (!pos || !idx?.length) return;

    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    }

    const edgeMap = new Map<string, number>();
    const triCount = idx.length / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx[t * 3];
      const i1 = idx[t * 3 + 1];
      const i2 = idx[t * 3 + 2];
      const edges: [number, number][] = [
        [i0, i1],
        [i1, i2],
        [i2, i0],
      ];
      for (const [a, b] of edges) {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        edgeMap.set(key, (edgeMap.get(key) || 0) + 1);
      }

      const ax = pos[i0 * 3];
      const ay = pos[i0 * 3 + 1];
      const az = pos[i0 * 3 + 2];
      const bx = pos[i1 * 3];
      const by = pos[i1 * 3 + 1];
      const bz = pos[i1 * 3 + 2];
      const cx = pos[i2 * 3];
      const cy = pos[i2 * 3 + 1];
      const cz = pos[i2 * 3 + 2];
      surfaceArea += triangleArea(ax, ay, az, bx, by, bz, cx, cy, cz);
      volume += signedTriangleVolume(ax, ay, az, bx, by, bz, cx, cy, cz);
    }

    for (const [key, cnt] of edgeMap) {
      if (cnt !== 2) continue;
      const [a, b] = key.split("_").map(Number);
      const ax = pos[a * 3];
      const ay = pos[a * 3 + 1];
      const az = pos[a * 3 + 2];
      const bx = pos[b * 3];
      const by = pos[b * 3 + 1];
      const bz = pos[b * 3 + 2];
      const len = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2);
      if (len > 0.1) edgeLengths.push(len);
    }

    if (mesh.brep_faces?.length) {
      for (const face of mesh.brep_faces) {
        const pts: number[][] = [];
        for (let t = face.first; t <= face.last && t < triCount; t++) {
          for (let k = 0; k < 3; k++) {
            const vi = idx[t * 3 + k];
            pts.push([pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]]);
          }
        }
        if (pts.length < 9) continue;
        const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        const cz = pts.reduce((s, p) => s + p[2], 0) / pts.length;
        const dists = pts.map((p) =>
          Math.sqrt((p[0] - cx) ** 2 + (p[1] - cy) ** 2 + (p[2] - cz) ** 2)
        );
        const mean = dists.reduce((a, b) => a + b, 0) / dists.length;
        const variance =
          dists.reduce((s, d) => s + (d - mean) ** 2, 0) / dists.length;
        const cv = Math.sqrt(variance) / (mean || 1);
        if (mean > 0.5 && cv < 0.08) {
          cylindricalFaces.push({
            radius: roundMm(mean),
            meshIndex,
            first: face.first,
            last: face.last,
          });
        }
      }
    }
  });

  const width = roundMm(maxX - minX);
  const height = roundMm(maxY - minY);
  const depth = roundMm(maxZ - minZ);

  return {
    boundingBox: { width, height, depth },
    edgeLengths,
    cylindricalFaces,
    surfaceArea: roundMm(surfaceArea, 1),
    volume: roundMm(Math.abs(volume), 1),
  };
}

async function loadOcct(): Promise<any> {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const occtimportjs = require("occt-import-js");
  return occtimportjs();
}

export async function extractDimensionsFromStepFile(
  filePath: string
): Promise<DimensionExtractionResult> {
  const warnings: string[] = [];
  const rows: ExtractedDimensionRow[] = [];

  const buffer = fs.readFileSync(filePath);
  const stepText = buffer.toString("utf8", 0, Math.min(buffer.length, 8_000_000));

  const textData = parseStepTextEntities(stepText);
  const occt = await loadOcct();
  const parseResult = occt.ReadStepFile
    ? occt.ReadStepFile(new Uint8Array(buffer), null)
    : occt.ReadFile("step", new Uint8Array(buffer), null);

  if (!parseResult?.success && parseResult?.meshes?.length === 0) {
    warnings.push("STEP geometry parse failed; only text entities used if present.");
  }

  const meshes: OcctMesh[] = parseResult?.meshes || [];
  if (!meshes.length) {
    warnings.push("No triangulated geometry found in STEP file.");
    return {
      rows,
      warnings,
      properties: {
        boundingBox: null,
        surfaceAreaMm2: null,
        volumeMm3: null,
        meshCount: 0,
        units: "mm",
      },
    };
  }

  const geo = analyzeMeshGeometry(meshes);

  rows.push({
    type: "bounding",
    value: geo.boundingBox.width,
    unit: "mm",
    count: 1,
    location: "width",
    featureName: "Overall width",
    source: "geometry",
    meta: { kind: "bounding", axis: "x" },
  });
  rows.push({
    type: "bounding",
    value: geo.boundingBox.height,
    unit: "mm",
    count: 1,
    location: "height",
    featureName: "Overall height",
    source: "geometry",
    meta: { kind: "bounding", axis: "y" },
  });
  rows.push({
    type: "bounding",
    value: geo.boundingBox.depth,
    unit: "mm",
    count: 1,
    location: "depth",
    featureName: "Overall depth",
    source: "geometry",
    meta: { kind: "bounding", axis: "z" },
  });

  const dims = [geo.boundingBox.width, geo.boundingBox.height, geo.boundingBox.depth].sort(
    (a, b) => a - b
  );
  rows.push({
    type: "thickness",
    value: dims[0],
    unit: "mm",
    count: 1,
    featureName: "Min extent (est. thickness)",
    source: "geometry",
    meta: { kind: "thickness" },
  });

  rows.push({
    type: "area",
    value: geo.surfaceArea,
    unit: "mm2",
    count: 1,
    featureName: "Surface area",
    source: "geometry",
  });

  rows.push({
    type: "volume",
    value: geo.volume,
    unit: "mm3",
    count: 1,
    featureName: "Volume",
    source: "geometry",
  });

  const stepHoleClusters = clusterValues(
    textData.holes.map((h) => h.diameter),
    0.01,
    0.1
  );
  for (const c of stepHoleClusters) {
    rows.push({
      type: "hole",
      value: roundMm(c.value),
      unit: "mm",
      count: c.count,
      featureName: "Hole (STEP entity)",
      source: "step_entity",
      meta: { kind: "hole", diameter: roundMm(c.value) },
    });
  }

  const geoHoleClusters = clusterValues(
    geo.cylindricalFaces.map((f) => f.radius * 2),
    0.01,
    0.1
  );
  for (const c of geoHoleClusters) {
    const match = geo.cylindricalFaces.find(
      (f) => Math.abs(f.radius * 2 - c.value) < 0.15
    );
    rows.push({
      type: "hole",
      value: roundMm(c.value),
      unit: "mm",
      count: c.count,
      location: "cylindrical face",
      featureName: "Hole (geometry)",
      source: "geometry",
      meta: match
        ? {
            kind: "brep_faces",
            meshIndex: match.meshIndex,
            first: match.first,
            last: match.last,
          }
        : { kind: "hole", diameter: roundMm(c.value) },
    });
  }

  const stepRadiusClusters = clusterValues(
    textData.radii.map((r) => r.radius),
    0.01,
    0.05
  );
  for (const c of stepRadiusClusters) {
    rows.push({
      type: "radius",
      value: roundMm(c.value),
      unit: "mm",
      count: c.count,
      featureName: "Radius (STEP entity)",
      source: "step_entity",
      meta: { kind: "radius", radius: roundMm(c.value) },
    });
  }

  const edgeClusters = clusterValues(geo.edgeLengths, 0.008, 0.1).slice(0, 24);
  for (const c of edgeClusters) {
    if (c.value < 0.2) continue;
    rows.push({
      type: "edge",
      value: roundMm(c.value),
      unit: "mm",
      count: c.count,
      featureName: "Edge length",
      source: "geometry",
      meta: { kind: "edge_length", lengthMm: roundMm(c.value) },
    });
  }

  for (const name of textData.products.slice(0, 8)) {
    rows.push({
      type: "annotation",
      value: 0,
      unit: "mm",
      count: 1,
      featureName: name,
      source: "step_entity",
      meta: { kind: "product", name },
    });
  }

  if (!stepHoleClusters.length && !geoHoleClusters.length) {
    warnings.push(
      "No cylindrical holes detected. Complex curves may appear as edge lengths only."
    );
  }
  if (!textData.holes.length && !textData.radii.length) {
    warnings.push("Dimensions auto-calculated from geometry (no PMI in STEP text).");
  }

  return {
    rows,
    warnings,
    properties: {
      boundingBox: geo.boundingBox,
      surfaceAreaMm2: geo.surfaceArea,
      volumeMm3: geo.volume,
      meshCount: meshes.length,
      units: "mm",
    },
  };
}
