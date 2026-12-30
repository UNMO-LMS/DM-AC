import React, { useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const BARS = [5, 9, 13, 8, 15, 11, 6, 12, 16, 10, 7, 14, 9, 5, 11, 15, 8, 12, 6, 10, 14, 7, 9, 5];

function clock(seconds: number): string {
  if (!Number.isFinite(seconds)) return "--:--";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const VoiceMessage: React.FC<{ src: string; name: string }> = ({ src, name }) => {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(NaN);
  const [elapsed, setElapsed] = useState(0);

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => setPlaying(false));
    else el.pause();
  };

  return (
    <div className="w-[260px] max-w-full h-10 flex items-center gap-2" title={name}>
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => {
          setElapsed(e.currentTarget.currentTime);
          setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1));
        }}
        onEnded={() => setProgress(0)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className="w-7 h-7 shrink-0 rounded-full bg-[var(--tc-primary)] hover:bg-[var(--tc-primary-hover)] text-white flex items-center justify-center"
      >
        {playing ? <Pause className="w-[13px] h-[13px]" /> : <Play className="w-[13px] h-[13px] ml-px" />}
      </button>
      <span className="flex-1 flex items-center justify-between h-4" aria-hidden>
        {BARS.map((height, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-full ${i / BARS.length < progress ? "bg-[var(--tc-primary)]" : "bg-[var(--tc-wave)]"}`}
            style={{ height }}
          />
        ))}
      </span>
      <span className="shrink-0 text-[length:var(--tc-text-meta)] text-[var(--tc-primary)]">{clock(Number.isFinite(duration) ? duration : elapsed)}</span>
    </div>
  );
};
