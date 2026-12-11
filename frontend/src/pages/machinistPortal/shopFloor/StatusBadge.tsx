import type { ReactElement } from "react";
import type { Status, StatusHint } from "./types";
import { badgeLabelFor } from "./data";
import { AlertIcon, CheckCircleIcon, HourglassIcon, PlayIcon, WrenchIcon } from "./icons";

const ICONS: Record<Status, ReactElement> = {
  running: <PlayIcon width={12} height={12} />,
  waiting: <HourglassIcon width={12} height={12} />,
  pending: <WrenchIcon width={12} height={12} />,
  available: <CheckCircleIcon width={12} height={12} />,
  down: <AlertIcon width={12} height={12} />,
};

interface Props {
  status: Status;
  statusHint?: StatusHint;
  light?: boolean;
}

export function StatusBadge({ status, statusHint, light = false }: Props) {
  return (
    <span className={`badge badge--${status}${light ? " badge--light" : ""}`}>
      {light ? <span className="dot" aria-hidden="true" /> : ICONS[status]}
      {badgeLabelFor(status, statusHint)}
    </span>
  );
}
