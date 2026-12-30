import React from "react";

const EMOJIS = [
  "😀", "😂", "😍", "🥳", "👍", "👎", "🙏", "🔥", "❤️", "💯",
  "✅", "❌", "🎉", "😊", "🤔", "👀", "💪", "🚀", "⭐", "📎",
];

interface Props {
  onPick: (emoji: string) => void;
  onClose: () => void;
}

export const EmojiPicker: React.FC<Props> = ({ onPick, onClose }) => (
  <div className="w-56 grid grid-cols-5 gap-1">
    {EMOJIS.map((e) => (
      <button
        key={e}
        type="button"
        onClick={() => {
          onPick(e);
          onClose();
        }}
        className="text-xl p-1.5 rounded-lg hover:bg-[var(--tc-primary-soft)]"
      >
        {e}
      </button>
    ))}
  </div>
);
