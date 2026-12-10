/** Session flag: require password after network/WiFi disconnect. */
export const NETWORK_LOCK_KEY = "mrp_network_lock";
export const NETWORK_LOCK_EMAIL_KEY = "mrp_network_lock_email";

const PUBLIC_PATH_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/kiosk/unlock",
  "/machinist-portal/login",
];

export function isPublicAuthPath(pathname: string): boolean {
  const path = (pathname.replace(/\/+$/, "") || "/").split("?")[0];
  return PUBLIC_PATH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export function isNetworkLocked(): boolean {
  try {
    return sessionStorage.getItem(NETWORK_LOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function setNetworkLock(email?: string | null): void {
  try {
    sessionStorage.setItem(NETWORK_LOCK_KEY, "1");
    if (email) sessionStorage.setItem(NETWORK_LOCK_EMAIL_KEY, email);
  } catch {
    /* ignore */
  }
}

export function clearNetworkLock(): void {
  try {
    sessionStorage.removeItem(NETWORK_LOCK_KEY);
    sessionStorage.removeItem(NETWORK_LOCK_EMAIL_KEY);
  } catch {
    /* ignore */
  }
}

export function getNetworkLockEmail(): string {
  try {
    return sessionStorage.getItem(NETWORK_LOCK_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}
