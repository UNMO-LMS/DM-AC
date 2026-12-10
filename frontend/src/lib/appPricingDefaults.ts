import { api } from "./api";

let cachedDefaultUseMaterialFormulaPricing: boolean | null = null;

/** Set from GET /api/auth/me `appConfig` (server env). */
export function setDefaultUseMaterialFormulaPricingFromServer(value: boolean): void {
  cachedDefaultUseMaterialFormulaPricing = Boolean(value);
}

/** Last value from auth/me; false until loaded. */
export function getDefaultUseMaterialFormulaPricing(): boolean {
  return cachedDefaultUseMaterialFormulaPricing ?? false;
}

/** Fetch once per session from backend (no Vite env). */
export async function ensureDefaultUseMaterialFormulaPricing(): Promise<boolean> {
  if (cachedDefaultUseMaterialFormulaPricing !== null) {
    return cachedDefaultUseMaterialFormulaPricing;
  }
  try {
    const res = await api.get("/api/auth/me");
    const v = Boolean(res.data?.appConfig?.defaultUseMaterialFormulaPricing);
    cachedDefaultUseMaterialFormulaPricing = v;
    return v;
  } catch {
    cachedDefaultUseMaterialFormulaPricing = false;
    return false;
  }
}
