import { createContext } from "react";
import type { ExtensionFrameKind } from "./extensionCanvas.types";

export const ExtensionFrameRegistryContext = createContext<{
  setFrame: (kind: ExtensionFrameKind, node: HTMLIFrameElement | null) => void;
} | null>(null);
