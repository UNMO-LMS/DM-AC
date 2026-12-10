export type Status = "running" | "waiting" | "pending" | "available" | "down";

/** Refines the badge when `status` is `waiting` or `pending`. */
export type StatusHint = "first_off" | "paused" | "setup" | "queued" | null;

export type View = "machines" | "processes";

export type Footer =
  | { kind: "timer"; baseSeconds: number }
  | { kind: "text"; text: string; accent?: boolean };

export interface Person {
  name: string;
  initials: string;
}

/** One card on the left grid. Machines and processes share this shape. */
export interface CardItem {
  id: string;
  /** Numeric machine/process id from the API */
  machineId: number;
  name: string;
  subtitle: string;
  status: Status;
  statusHint?: StatusHint;
  image: string;
  jobText?: string;
  percent?: number;
  note?: string;
  barPercent: number;
  person?: Person;
  personFallback: string;
  footer: Footer;
  activeAssignmentId?: number | null;
}

export type LoginKind = "operator" | "admin";
