import React, { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import { isSchedulingAudioUnlocked, unlockSchedulingAudio } from "../../lib/schedulingAudio";

interface Props {
  /** When true, show overlay until user enables sound (live board). */
  required: boolean;
  onUnlocked?: () => void;
}

export const SchedulingSoundUnlockOverlay: React.FC<Props> = ({ required, onUnlocked }) => {
  const [needsUnlock, setNeedsUnlock] = useState(false);

  useEffect(() => {
    if (!required) {
      setNeedsUnlock(false);
      return;
    }
    setNeedsUnlock(!isSchedulingAudioUnlocked());
  }, [required]);

  if (!required || !needsUnlock) return null;

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-6">
      <button
        type="button"
        onClick={async () => {
          const ok = await unlockSchedulingAudio();
          if (ok) {
            setNeedsUnlock(false);
            onUnlocked?.();
          }
        }}
        className="max-w-md w-full rounded-2xl bg-white p-8 shadow-2xl text-center border border-gray-200 hover:bg-gray-50 transition-colors"
      >
        <Volume2 className="w-12 h-12 text-[#8B0000] mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Enable shop floor sounds</h2>
        <p className="text-sm text-gray-600 mb-6">
          Tap once to allow audio alerts for new jobs, completions, and operations moving forward. Required by your
          browser for unattended displays.
        </p>
        <span className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#8B0000] text-white font-semibold text-sm">
          Enable sound
        </span>
      </button>
    </div>
  );
};
