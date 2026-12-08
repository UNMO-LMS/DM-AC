import { createContext, useContext, useState, useCallback } from "react";

type TutorialMode = "idle" | "choice" | "fields";

export interface StartTutorialOptions {
  force?: boolean;
  skipChoice?: boolean;
}

interface TutorialContextValue {
  mode: TutorialMode;
  activeScreenId: string | null;
  startTutorial: (screenId: string, options?: StartTutorialOptions) => void;
  chooseFields: () => void;
  skip: () => void;
  cancel: () => void;
  finish: () => void;
}

const TutorialContext = createContext<TutorialContextValue | null>(null);

export function TutorialProvider({
  children,
  tutorialEnabled,
  completedScreens,
  onComplete,
}: {
  children: React.ReactNode;
  tutorialEnabled: boolean;
  completedScreens: string[];
  onComplete: (screenId: string) => void;
}) {
  const [mode, setMode] = useState<TutorialMode>("idle");
  const [activeScreenId, setActiveScreenId] = useState<string | null>(null);

  const finish = useCallback(() => {
    if (activeScreenId) onComplete(activeScreenId);
    setMode("idle");
    setActiveScreenId(null);
  }, [activeScreenId, onComplete]);

  const cancel = useCallback(() => {
    setMode("idle");
    setActiveScreenId(null);
  }, []);

  const startTutorial = useCallback(
    (screenId: string, options: StartTutorialOptions = {}) => {
      const { force = false, skipChoice = false } = options;
      if (!force && (!tutorialEnabled || completedScreens.includes(screenId))) return;
      setActiveScreenId(screenId);
      setMode(skipChoice ? "fields" : "choice");
    },
    [tutorialEnabled, completedScreens]
  );

  const chooseFields = useCallback(() => setMode("fields"), []);
  const skip = finish;

  return (
    <TutorialContext.Provider
      value={{
        mode,
        activeScreenId,
        startTutorial,
        chooseFields,
        skip,
        cancel,
        finish,
      }}
    >
      {children}
    </TutorialContext.Provider>
  );
}

export const useTutorial = () => {
  const ctx = useContext(TutorialContext);
  if (!ctx) throw new Error("useTutorial must be used within TutorialProvider");
  return ctx;
};
