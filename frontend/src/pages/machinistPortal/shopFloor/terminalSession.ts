const MACHINE_KEY = "machinistTerminalMachineId";
const EXPIRES_KEY = "machinistTerminalExpiresAt";
const KIND_KEY = "machinistTerminalSessionKind";

export type TerminalSession = {
  machineId: number;
  expiresAt: number;
};

export function storeTerminalSession(machineId: number, expiresAt: number) {
  sessionStorage.setItem(MACHINE_KEY, String(machineId));
  sessionStorage.setItem(EXPIRES_KEY, String(expiresAt));
  sessionStorage.setItem(KIND_KEY, "machinist_terminal");
}

export function clearTerminalSession() {
  sessionStorage.removeItem(MACHINE_KEY);
  sessionStorage.removeItem(EXPIRES_KEY);
  sessionStorage.removeItem(KIND_KEY);
}

export function readTerminalSession(): TerminalSession | null {
  const kind = sessionStorage.getItem(KIND_KEY);
  if (kind !== "machinist_terminal") return null;
  const machineId = Number(sessionStorage.getItem(MACHINE_KEY));
  const expiresAt = Number(sessionStorage.getItem(EXPIRES_KEY));
  if (!Number.isFinite(machineId) || machineId <= 0) return null;
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return null;
  return { machineId, expiresAt };
}

export function isTerminalSessionExpired(now = Date.now()): boolean {
  const session = readTerminalSession();
  if (!session) return false;
  return now >= session.expiresAt;
}
