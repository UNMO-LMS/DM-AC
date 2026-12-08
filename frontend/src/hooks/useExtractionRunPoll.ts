import { useEffect } from "react";
import {
  jobDimensionalInspectionApi,
  type DimensionalExtractionRun,
} from "../api/jobDimensionalInspectionApi";

type Options = {
  jobId: number;
  versionId: number | null;
  activeRun: DimensionalExtractionRun | null;
  intervalMs?: number;
  onUpdate: (run: DimensionalExtractionRun) => void;
  onCompleted: (run: DimensionalExtractionRun) => void;
  onFailed: (run: DimensionalExtractionRun) => void;
};

/**
 * Polls an in-flight extraction run until terminal status. Stops on unmount.
 */
export function useExtractionRunPoll({
  jobId,
  versionId,
  activeRun,
  intervalMs = 450,
  onUpdate,
  onCompleted,
  onFailed,
}: Options): void {
  useEffect(() => {
    if (!versionId || !activeRun?.id) return;
    if (activeRun.status === "completed" || activeRun.status === "failed") return;

    let cancelled = false;

    const poll = async () => {
      if (cancelled) return;
      try {
        const run = await jobDimensionalInspectionApi.getExtractionRun(
          jobId,
          versionId,
          activeRun.id
        );
        if (cancelled || !run) return;
        onUpdate(run);
        if (run.status === "completed") onCompleted(run);
        else if (run.status === "failed") onFailed(run);
      } catch {
        /* transient */
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    activeRun?.id,
    activeRun?.status,
    intervalMs,
    jobId,
    onCompleted,
    onFailed,
    onUpdate,
    versionId,
  ]);
}
