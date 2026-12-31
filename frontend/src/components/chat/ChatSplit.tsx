import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Splitter } from "antd";

/** Widths of the resizable conversation list, in pixels. */
export const LIST_WIDTH = { min: 230, initial: 295, max: 460 };
const STORE_KEY = "tc.listWidth";
const NARROW = "(max-width: 767px)";

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

function savedWidth(): number {
  try {
    const value = localStorage.getItem(STORE_KEY);
    if (value !== null && Number.isFinite(Number(value))) return Number(value);
  } catch {
    // Storage blocked: the default width is used.
  }
  return LIST_WIDTH.initial;
}

function save(width: number) {
  try {
    localStorage.setItem(STORE_KEY, String(Math.round(width)));
  } catch {
    // The width then lasts until the page is reloaded.
  }
}

interface Props {
  list: React.ReactNode;
  children: React.ReactNode;
  /** On a phone only one side shows: the thread when a chat is open, otherwise the list. */
  threadOpen: boolean;
  /** A panel inside the list was asked for, so a collapsed list has to open again. */
  listNeeded?: boolean;
}

/** Conversation list and thread with a draggable divider. Double-click the divider to reset it. */
export const ChatSplit: React.FC<Props> = ({ list, children, threadOpen, listNeeded }) => {
  const narrow = useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches);
  const [width, setWidth] = useState(savedWidth);
  const reset = () => {
    setWidth(LIST_WIDTH.initial);
    save(LIST_WIDTH.initial);
  };
  useEffect(() => {
    if (listNeeded && !narrow && width < LIST_WIDTH.min) reset();
    // Only a new request reopens the list; collapsing it by hand must stay collapsed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listNeeded]);

  return (
    <Splitter
      className={`tc-split flex-1 min-h-0 min-w-0 ${narrow ? "tc-split-narrow" : ""}`}
      collapsible={{ motion: true }}
      onResize={(sizes) => !narrow && setWidth(sizes[0])}
      onResizeEnd={(sizes) => !narrow && save(sizes[0])}
      onCollapse={(_, sizes) => {
        if (narrow) return;
        setWidth(sizes[0]);
        save(sizes[0]);
      }}
      onDraggerDoubleClick={reset}
    >
      <Splitter.Panel
        size={narrow ? (threadOpen ? "0%" : "100%") : width}
        min={narrow ? 0 : LIST_WIDTH.min}
        max={narrow ? "100%" : LIST_WIDTH.max}
        resizable={!narrow}
        collapsible={!narrow}
      >
        <div className="tc-list h-full flex flex-col min-h-0">{list}</div>
      </Splitter.Panel>
      <Splitter.Panel min={narrow ? 0 : 340}>
        <div className="relative h-full flex min-h-0 min-w-0">{children}</div>
      </Splitter.Panel>
    </Splitter>
  );
};
