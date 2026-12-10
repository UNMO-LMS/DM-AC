/** Fixed-scale decimal arithmetic (no binary float limit-band error). */

export type ScaledDecimal = {
  sign: 1 | -1;
  /** Magnitude as non-negative integer in units of 10^-scale */
  value: bigint;
  scale: number;
};

const SCALE_CAP = 6;

function parseScaled(raw: string): ScaledDecimal | null {
  const s = String(raw).replace(/[^\d.+-\s]/g, "").trim();
  const m = s.match(/^([+-])?\s*(\d+)(?:\.(\d+))?$/);
  if (!m) return null;
  let sign: 1 | -1 = m[1] === "-" ? -1 : 1;
  const whole = m[2];
  const frac = (m[3] ?? "").slice(0, SCALE_CAP);
  const scale = frac.length;
  const digits = whole + frac.padEnd(scale, "0");
  const value = BigInt(digits);
  if (value === 0n) sign = 1;
  return { sign, value, scale };
}

function alignScale(a: ScaledDecimal, b: ScaledDecimal): { a: ScaledDecimal; b: ScaledDecimal } {
  const scale = Math.min(Math.max(a.scale, b.scale, 0), SCALE_CAP);
  const up = (d: ScaledDecimal): ScaledDecimal => {
    if (d.scale === scale) return d;
    const diff = scale - d.scale;
    return { ...d, value: d.value * 10n ** BigInt(diff), scale };
  };
  return { a: up(a), b: up(b) };
}

function signedMagnitude(d: ScaledDecimal): bigint {
  return d.sign < 0 ? -d.value : d.value;
}

function add(a: ScaledDecimal, b: ScaledDecimal): ScaledDecimal {
  const { a: aa, b: bb } = alignScale(a, b);
  const av = signedMagnitude(aa);
  const bv = signedMagnitude(bb);
  const sum = av + bv;
  if (sum < 0n) return { sign: -1, value: -sum, scale: aa.scale };
  return { sign: 1, value: sum, scale: aa.scale };
}

function sub(a: ScaledDecimal, b: ScaledDecimal): ScaledDecimal {
  const { a: aa, b: bb } = alignScale(a, b);
  const av = signedMagnitude(aa);
  const bv = signedMagnitude(bb);
  const diff = av - bv;
  if (diff < 0n) return { sign: -1, value: -diff, scale: aa.scale };
  return { sign: 1, value: diff, scale: aa.scale };
}

/** Trim trailing zeros; max SCALE_CAP fractional digits. */
export function formatTrimmedDecimal(raw: string): string {
  const trimmed = String(raw).trim();
  const fracMatch = trimmed.match(/^([+-])?\s*\d+\.(\d+)$/);
  const fracPart = fracMatch?.[2] ?? "";
  const p = parseScaled(trimmed);
  if (!p) return trimmed;
  let out = formatScaled(p);
  // Single trailing ".0" in source (e.g. 99.0) keeps one decimal place; "20.00" trims to 20.
  if (fracPart.length === 1 && fracPart === "0" && !out.includes(".")) {
    out = `${out}.0`;
  }
  return out;
}

function nominalFractionalDigits(nominalRaw: string): number {
  const m = String(nominalRaw).match(/\.(\d+)/);
  return m ? m[1].length : 0;
}

/** Format a band endpoint with at least the fractional precision of the source nominal. */
export function formatBandEndpoint(nominalRaw: string, d: ScaledDecimal): string {
  const minFrac = nominalFractionalDigits(nominalRaw);
  let out = formatScaled(d);
  if (minFrac === 0) return out;
  const negative = out.startsWith("-");
  const core = negative ? out.slice(1) : out;
  if (!core.includes(".")) {
    out = `${core}.${"0".repeat(minFrac)}`;
  } else {
    const [whole, frac = ""] = core.split(".");
    const padded = (frac + "0".repeat(minFrac)).slice(0, minFrac);
    out = `${whole}.${padded}`;
  }
  return negative ? `-${out}` : out;
}

function formatScaled(d: ScaledDecimal): string {
  const scale = d.scale;
  const digits = d.value.toString().padStart(scale + 1, "0");
  if (scale === 0) {
    return (d.sign < 0 ? "-" : "") + digits;
  }
  const whole = digits.slice(0, -scale) || "0";
  let frac = digits.slice(-scale);
  frac = frac.replace(/0+$/, "");
  const core = frac.length ? `${whole}.${frac}` : whole;
  return (d.sign < 0 ? "-" : "") + core;
}

export type SymmetricBand = {
  min: string;
  max: string;
  nominal: string;
  tolerancePlus: string;
  toleranceMinus: string;
};

/** Symmetric ± band: min = nominal − tol, max = nominal + tol. */
export type BilateralBand = {
  min: string;
  max: string;
  nominal: string;
  tolerancePlus: string;
  toleranceMinus: string;
  /** "bilateral" when both legs non-zero; "unilateral" when one leg is zero. */
  formatRule: "bilateral" | "unilateral";
};

function decimalIsZero(raw: string): boolean {
  const p = parseScaled(raw);
  return p != null && p.value === 0n;
}

/** Asymmetric +/− band: min = nominal − minus, max = nominal + plus. */
export function bilateralMinMax(nominal: string, plus: string, minus: string): BilateralBand | null {
  const n = parseScaled(nominal);
  const p = parseScaled(plus);
  const m = parseScaled(minus);
  if (!n || !p || !m) return null;
  if (p.sign < 0 || m.sign < 0) return null;
  const min = sub(n, m);
  const max = add(n, p);
  const plusZero = decimalIsZero(plus);
  const minusZero = decimalIsZero(minus);
  if (plusZero && minusZero) return null;
  const formatRule: BilateralBand["formatRule"] =
    plusZero || minusZero ? "unilateral" : "bilateral";
  return {
    nominal: formatTrimmedDecimal(nominal),
    tolerancePlus: formatTrimmedDecimal(plus),
    toleranceMinus: formatTrimmedDecimal(minus),
    min: formatBandEndpoint(nominal, min),
    max: formatBandEndpoint(nominal, max),
    formatRule,
  };
}

export function symmetricMinMax(nominal: string, tolerance: string): SymmetricBand | null {
  const n = parseScaled(nominal);
  const t = parseScaled(tolerance);
  if (!n || !t || t.sign < 0) return null;
  const min = sub(n, t);
  const max = add(n, t);
  return {
    nominal: formatTrimmedDecimal(nominal),
    tolerancePlus: formatTrimmedDecimal(tolerance),
    toleranceMinus: formatTrimmedDecimal(tolerance),
    min: formatBandEndpoint(nominal, min),
    max: formatBandEndpoint(nominal, max),
  };
}
