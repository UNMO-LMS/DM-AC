import React from "react";
import { Flex, Skeleton } from "antd";

/** Shimmer placeholders that follow the sizes of the real Team Chat layout. */

const Bone: React.FC<{ w: number; h?: number; r?: number }> = ({ w, h = 9, r = 5 }) => (
  <Skeleton.Node active style={{ width: w, height: h, borderRadius: r, display: "block" }}>
    <span />
  </Skeleton.Node>
);

const Dot: React.FC<{ size: number }> = ({ size }) => <Skeleton.Avatar active size={size} shape="circle" />;

/** A bone that takes the remaining width of its row. */
const Stretch: React.FC<{ h: number; r: number }> = ({ h, r }) => (
  <div className="flex-1 min-w-0 [&_.ant-skeleton]:!block [&_.ant-skeleton-node]:!w-full">
    <Bone w={0} h={h} r={r} />
  </div>
);

const busy = { role: "status", "aria-busy": true, "aria-label": "Loading" } as const;

const ROWS = [
  [112, 176],
  [164, 188],
  [84, 142],
  [92, 160],
  [104, 184],
  [72, 130],
  [120, 150],
];

export const SidebarSkeleton: React.FC = () => (
  <div {...busy} className="w-full h-full flex flex-col min-h-0 overflow-hidden bg-[var(--tc-list-bg)]">
    <Flex align="center" gap={8} className="h-[52px] shrink-0 px-[11px] border-b border-[var(--tc-divider)]">
      <Stretch h={29} r={9} />
      <Bone w={32} h={32} r={9} />
    </Flex>
    <Flex align="center" gap={7} className="h-[42px] shrink-0 px-[11px]">
      {[34, 58, 50, 50].map((w, i) => (
        <Bone key={i} w={w} h={21} r={14} />
      ))}
    </Flex>
    <div className="flex-1 min-h-0 overflow-hidden py-[3px] px-[5px]">
      {ROWS.map(([name, preview], i) => (
        <Flex key={i} align="center" gap={10} className="h-14 px-3">
          <Dot size={32} />
          <Flex vertical gap={7} className="flex-1 min-w-0">
            <Flex justify="space-between" gap={8}>
              <Bone w={name} />
              <Bone w={26} h={7} />
            </Flex>
            <Bone w={preview} h={8} />
          </Flex>
        </Flex>
      ))}
    </div>
  </div>
);

const BUBBLES = [
  { own: false, w: 180, lines: [130] },
  { own: true, w: 62, lines: [30] },
  { own: false, w: 250, lines: [220, 150] },
  { own: true, w: 190, lines: [160] },
  { own: false, w: 200, lines: [165] },
];

export const MessagesSkeleton: React.FC = () => (
  <div {...busy} className="flex-1 min-h-0 overflow-hidden px-3 lg:px-[18px] pt-4">
    <Flex justify="center" className="mb-[15px]">
      <Bone w={52} h={21} r={12} />
    </Flex>
    {BUBBLES.map((b, i) => (
      <Flex key={i} gap={8} justify={b.own ? "flex-end" : "flex-start"} className="mt-3">
        {!b.own && <Dot size={22} />}
        <Flex
          vertical
          gap={7}
          style={{ width: b.w }}
          className={`max-w-[80%] overflow-hidden px-3 py-2.5 border ${
            b.own
              ? "bg-[var(--tc-outgoing)] border-[var(--tc-outgoing-border)] rounded-[10px_10px_3px_10px]"
              : "bg-[var(--tc-surface)] border-[var(--tc-border)] rounded-[9px_9px_9px_2px]"
          }`}
        >
          {!b.own && <Bone w={74} />}
          {b.lines.map((w, j) => (
            <Bone key={j} w={w} />
          ))}
          <Flex justify="flex-end">
            <Bone w={24} h={7} />
          </Flex>
        </Flex>
      </Flex>
    ))}
  </div>
);

export const ThreadSkeleton: React.FC = () => (
  <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full">
    <Flex align="center" justify="space-between" className="h-[52px] shrink-0 px-4 bg-[var(--tc-header-bg)] border-b border-[var(--tc-header-border)]">
      <Flex align="center" gap={10}>
        <Dot size={34} />
        <Flex vertical gap={7}>
          <Bone w={130} h={11} />
          <Bone w={82} h={8} />
        </Flex>
      </Flex>
      <Flex gap={10}>
        {[0, 1, 2].map((i) => (
          <Dot key={i} size={18} />
        ))}
      </Flex>
    </Flex>
    <MessagesSkeleton />
    <Flex align="center" gap={10} className="shrink-0 min-h-[44px] px-3 lg:px-[17px] py-[7px] bg-[var(--tc-surface)] border-t border-[var(--tc-border)]">
      <Dot size={18} />
      <Dot size={18} />
      <Stretch h={30} r={18} />
      <Dot size={18} />
      <Dot size={32} />
    </Flex>
  </div>
);

/** Matches the "Select a conversation" screen. */
export const EmptyStateSkeleton: React.FC = () => (
  <Flex {...busy} vertical align="center" justify="center" className="flex-1 min-h-0 p-6">
    <Flex vertical align="center" className="w-full max-w-[376px] px-8 py-7 bg-[var(--tc-surface)] border border-[var(--tc-border)] rounded-2xl">
      <Bone w={54} h={54} r={27} />
      <Flex vertical align="center" gap={10} className="mt-4 mb-5">
        <Bone w={190} h={15} />
        <Bone w={260} />
        <Bone w={170} />
      </Flex>
      <Flex gap={10}>
        <Bone w={124} h={30} r={6} />
        <Bone w={104} h={30} r={6} />
      </Flex>
    </Flex>
  </Flex>
);

/** The whole page, shown before the signed-in user is known. */
export const ChatPageSkeleton: React.FC = () => (
  <div className="flex h-[100dvh] overflow-hidden bg-[var(--tc-surface)]">
    <Flex vertical align="center" gap={24} className="hidden md:flex w-[76px] shrink-0 pt-4 bg-[var(--tc-dark)]">
      {[40, 24, 24, 24, 24, 24, 24].map((size, i) => (
        <Bone key={i} w={size} h={size} r={7} />
      ))}
    </Flex>
    <div className="flex-1 min-w-0 flex flex-col">
      <Flex align="center" justify="space-between" className="h-[55px] shrink-0 px-4 border-b border-[var(--tc-divider)]">
        <Flex vertical gap={8}>
          <Bone w={96} h={14} />
          <Bone w={210} h={8} />
        </Flex>
        <Bone w={34} h={34} r={9} />
      </Flex>
      <div className="flex-1 min-h-0 flex">
        <div className="w-full md:w-[250px] lg:w-[295px] shrink-0 border-r border-[var(--tc-divider)]">
          <SidebarSkeleton />
        </div>
        <div className="hidden md:flex flex-1 min-w-0 flex-col">
          <EmptyStateSkeleton />
        </div>
      </div>
    </div>
  </div>
);
