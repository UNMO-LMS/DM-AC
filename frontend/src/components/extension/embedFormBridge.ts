const DIRTY_READER_KEY = "__mrpEmbedFormDirty";

type DirtyWindow = Window & {
  [DIRTY_READER_KEY]?: () => boolean;
};

export function publishEmbedFormDirty(readDirty: () => boolean): () => void {
  const target = window as DirtyWindow;
  target[DIRTY_READER_KEY] = readDirty;
  return () => {
    if (target[DIRTY_READER_KEY] === readDirty) {
      delete target[DIRTY_READER_KEY];
    }
  };
}

export function readEmbeddedFormDirty(frame: HTMLIFrameElement | null): boolean {
  try {
    const reader = (frame?.contentWindow as DirtyWindow | null)?.[DIRTY_READER_KEY];
    return typeof reader === "function" ? Boolean(reader()) : false;
  } catch {
    return false;
  }
}
