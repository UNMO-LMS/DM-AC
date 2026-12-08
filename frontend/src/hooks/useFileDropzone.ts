import { useCallback, useRef, useState } from "react";

/** Reliable drag-and-drop handlers (avoids flicker from child dragleave + form default behavior). */
export function useFileDropzone(onFiles: (files: FileList | File[]) => void) {
  const [dragOver, setDragOver] = useState(false);
  const depthRef = useRef(0);

  const hasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes("Files");

  const onDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasFiles(e)) return;
    depthRef.current += 1;
    setDragOver(true);
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (hasFiles(e)) e.dataTransfer.dropEffect = "copy";
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    depthRef.current = Math.max(0, depthRef.current - 1);
    if (depthRef.current === 0) setDragOver(false);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      depthRef.current = 0;
      setDragOver(false);
      if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
    },
    [onFiles]
  );

  return { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop };
}

/** Prevent browser opening dropped files when dragging over a form shell. */
export function preventFormFileDrop(e: React.DragEvent) {
  e.preventDefault();
  e.stopPropagation();
}
