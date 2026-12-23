import type { Status, StatusHint } from "./types";
import { badgeLabelFor } from "./data";
import { StatusIcon } from "./StatusIcon";

interface Props {
  status: Status;
  statusHint?: StatusHint;
  light?: boolean;
}

export function StatusBadge({ status, statusHint, light = false }: Props) {
  return (
    <span className={`badge badge--${status}${light ? " badge--light" : ""}`}>
      <StatusIcon status={status} statusHint={statusHint} size={13} />
      {badgeLabelFor(status, statusHint)}
    </span>
  );
}
