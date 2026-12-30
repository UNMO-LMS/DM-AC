import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

/** Records from the microphone and hands back a file that goes through the normal attachment flow. */
export function useVoiceRecorder(onFile: (file: File) => void, resetKey: string | null) {
  const recorder = useRef<MediaRecorder | null>(null);
  const session = useRef(0);
  const [recording, setRecording] = useState(false);

  const cancel = useCallback(() => {
    session.current += 1;
    if (recorder.current?.state === "recording") recorder.current.stop();
    recorder.current = null;
    setRecording(false);
  }, []);

  // Never carry a recording over to another conversation, or leave the mic on.
  useEffect(() => cancel, [resetKey, cancel]);

  const toggle = async () => {
    if (recorder.current) {
      recorder.current.stop();
      recorder.current = null;
      setRecording(false);
      return;
    }
    const mine = ++session.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (mine !== session.current) return release();
      const next = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      next.ondataavailable = (e) => chunks.push(e.data);
      next.onstop = () => {
        release();
        if (mine !== session.current) return;
        const type = next.mimeType || "audio/webm";
        const extension = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
        onFile(new File(chunks, `voice-${Date.now()}.${extension}`, { type }));
      };
      next.start();
      recorder.current = next;
      setRecording(true);
    } catch {
      toast.error("Microphone is not available");
    }
  };

  return { recording, toggle };
}
