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
  <div className="absolute bottom-full mb-2 right-0 w-64 bg-white rounded-xl shadow-[0_4px_16px_rgba(0,0,0,0.12)] border border-[#EEEEEF] p-2 grid grid-cols-5 gap-1 z-50">
    {EMOJIS.map((e) => (
      <button
        key={e}
        type="button"
        onClick={() => {
          onPick(e);
          onClose();
        }}
        className="text-xl p-1.5 rounded-lg hover:bg-[#FCEAEA]"
      >
        {e}
      </button>
    ))}
  </div>
);
