import React, { useState } from "react";
import { Settings2, Volume2, Volume1, VolumeX, Play } from "lucide-react";
import { refreshSchedulingSoundPrefs, testSchedulingSound, unlockSchedulingAudio } from "../../lib/schedulingAudio";
import {
  loadSchedulingSoundPrefs,
  saveSchedulingSoundPrefs,
  SCHEDULING_SOUND_LABELS,
  type SchedulingPitch,
  type SchedulingSoundPrefs,
} from "../../lib/schedulingSoundPreferences";

export const SchedulingSoundSettingsPanel: React.FC<{
  compact?: boolean;
  className?: string;
}> = ({ compact, className = "" }) => {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<SchedulingSoundPrefs>(() => loadSchedulingSoundPrefs());

  const apply = (next: SchedulingSoundPrefs) => {
    setPrefs(next);
    saveSchedulingSoundPrefs(next);
    refreshSchedulingSoundPrefs();
  };

  const toggleKey = (key: "opCreated" | "opCompleted" | "jobMoved") => {
    apply({ ...prefs, [key]: !prefs[key] });
  };

  const handleTestBeep = (
    event: "op_created" | "op_completed" | "job_moved" = "op_created",
    customPrefs?: SchedulingSoundPrefs
  ) => {
    void unlockSchedulingAudio();
    testSchedulingSound(event, customPrefs ?? prefs);
  };

  const handlePitchChange = (pitch: SchedulingPitch) => {
    const updated = { ...prefs, pitch };
    apply(updated);
    handleTestBeep("op_created", updated);
  };

  const handleVolumeChange = (vol: number) => {
    const updated = { ...prefs, volume: vol };
    apply(updated);
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => {
          void unlockSchedulingAudio();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1.5 border border-gray-200 bg-white font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs ${
          compact ? "px-2.5 py-1.5 text-xs rounded-md" : "px-4 py-2 text-sm rounded-xl font-semibold"
        }`}
        title="Sound alert & volume settings"
      >
        {!prefs.master || prefs.volume === 0 ? (
          <VolumeX className={compact ? "w-3.5 h-3.5 text-gray-400" : "w-4 h-4 text-gray-400"} />
        ) : prefs.volume < 50 ? (
          <Volume1 className={compact ? "w-3.5 h-3.5 text-gray-700" : "w-4 h-4 text-gray-700"} />
        ) : (
          <Volume2 className={compact ? "w-3.5 h-3.5 text-[#8B0000]" : "w-4 h-4 text-[#8B0000]"} />
        )}
        <span>Sounds</span>
        <Settings2 className={`opacity-60 ${compact ? "w-3 h-3" : "w-3.5 h-3.5"}`} />
      </button>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[200] cursor-default"
            aria-label="Close sound settings"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full mt-2 z-[210] w-80 rounded-2xl border border-gray-200 bg-white shadow-2xl p-4 text-left space-y-4">
            {/* Header & Master Toggle */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <p className="text-sm font-bold text-gray-900">Scheduling Audio</p>
                <p className="text-[11px] text-gray-500">Manage volume and event beeps</p>
              </div>
              <button
                type="button"
                onClick={() => apply({ ...prefs, master: !prefs.master })}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  prefs.master ? "bg-[#8B0000]" : "bg-gray-200"
                }`}
                role="switch"
                aria-checked={prefs.master}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    prefs.master ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Volume Control */}
            <div className={`space-y-2 ${!prefs.master ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                  {prefs.volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-gray-400" />
                  ) : prefs.volume < 50 ? (
                    <Volume1 className="w-3.5 h-3.5 text-gray-600" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#8B0000]" />
                  )}
                  <span>Volume</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-600 w-8 text-right">
                    {prefs.volume}%
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTestBeep("op_created")}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-[#8B0000] bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
                    title="Play test beep at current volume"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                    Test
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={prefs.volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  onMouseUp={() => handleTestBeep("op_created")}
                  onTouchEnd={() => handleTestBeep("op_created")}
                  className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#8B0000]"
                />
              </div>
            </div>

            {/* Pitch / Tone Frequency */}
            <div className={`space-y-1.5 ${!prefs.master ? "opacity-50 pointer-events-none" : ""}`}>
              <div className="flex items-center justify-between text-xs font-bold text-gray-800">
                <span>Frequency / Tone</span>
                <span className="text-[10px] font-normal text-gray-400">Select pitch</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 rounded-xl">
                {(
                  [
                    { id: "standard", label: "Standard" },
                    { id: "high", label: "High" },
                    { id: "crisp", label: "Crisp" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePitchChange(opt.id)}
                    className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center ${
                      prefs.pitch === opt.id
                        ? "bg-white text-[#8B0000] shadow-xs font-bold border border-gray-200"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    <div>{opt.label}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Notification Triggers */}
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <p className="text-xs font-bold text-gray-800 mb-1">Trigger sounds on:</p>
              {(
                [
                  { key: "opCreated", event: "op_created", label: SCHEDULING_SOUND_LABELS.op_created },
                  { key: "opCompleted", event: "op_completed", label: SCHEDULING_SOUND_LABELS.op_completed },
                  { key: "jobMoved", event: "job_moved", label: SCHEDULING_SOUND_LABELS.job_moved },
                ] as const
              ).map(({ key, event, label }) => (
                <div
                  key={key}
                  className={`flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-gray-50 text-xs text-gray-700 ${
                    !prefs.master ? "opacity-50 pointer-events-none" : ""
                  }`}
                >
                  <label className="flex items-start gap-2.5 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!prefs.master}
                      checked={prefs[key]}
                      onChange={() => toggleKey(key)}
                      className="mt-0.5 rounded border-gray-300 text-[#8B0000] focus:ring-[#8B0000]"
                    />
                    <span className="font-medium text-gray-800 leading-snug">{label}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTestBeep(event)}
                    className="p-1 text-gray-400 hover:text-[#8B0000] hover:bg-red-50 rounded transition-colors"
                    title={`Preview ${label} sound`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
