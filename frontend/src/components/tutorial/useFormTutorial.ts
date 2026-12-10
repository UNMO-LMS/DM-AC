import { useCallback, useEffect } from "react";
import { useTutorial } from "../../contexts/TutorialContext";
import type { TutorialConfig } from "../../lib/tutorials/entityForm.tutorial";
import { useFieldTour } from "./useFieldTour";

export function useFormTutorial(config: TutorialConfig) {
  const { startTutorial, cancel } = useTutorial();
  useFieldTour(config);

  useEffect(() => {
    return () => cancel();
  }, [cancel]);

  const startTour = useCallback(
    () => startTutorial(config.screenId, { force: true, skipChoice: true }),
    [startTutorial, config.screenId]
  );

  return { startTour, stepCount: config.steps.length };
}
