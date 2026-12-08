import { useState } from "react";

export interface Tag {
  id: number;
  label: string;
  color: string;
}

interface TagMultiSelectProps {
  selectedTags: Tag[];
  allTags: Tag[];
  onChange: (tags: Tag[]) => void;
  onCreateTag: (label: string) => Promise<Tag>;
  disabled?: boolean;
}

export function TagMultiSelect({
  selectedTags,
  allTags,
  onChange,
  onCreateTag,
  disabled = false,
}: TagMultiSelectProps) {
  const [input, setInput] = useState("");
  const [creating, setCreating] = useState(false);
  const tagLabel = input.trim().toUpperCase().slice(0, 3);
  const available = allTags.filter(
    (t) => t.label.trim().length === 3 && !selectedTags.some((s) => s.id === t.id)
  );

  const addTag = (tag: Tag) => {
    onChange([...selectedTags, tag]);
    setInput("");
  };

  const removeTag = (id: number) => {
    onChange(selectedTags.filter((t) => t.id !== id));
  };

  const handleCreate = async () => {
    const label = tagLabel;
    if (label.length !== 3 || creating) return;
    setCreating(true);
    try {
      const newTag = await onCreateTag(label);
      addTag(newTag);
    } finally {
      setCreating(false);
    }
  };

  const filtered = tagLabel
    ? available.filter((t) => t.label.toUpperCase().startsWith(tagLabel))
    : [];
  const canCreate =
    tagLabel.length === 3 &&
    !allTags.some((t) => t.label.trim().toUpperCase() === tagLabel);

  return (
    <div
      className={[
        "border border-gray-200 rounded-lg p-3 transition-shadow",
        disabled ? "bg-gray-50 opacity-70" : "focus-within:border-[#A00000] focus-within:ring-4 focus-within:ring-[#A00000]/20",
      ].join(" ")}
    >
      <div className="flex flex-wrap gap-2 mb-2">
        {selectedTags.map((tag) => (
          <span
            key={tag.id}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
            style={{ background: `${tag.color}1A`, color: tag.color }}
          >
            {tag.label}
            {!disabled && (
              <button
                type="button"
                onClick={() => removeTag(tag.id)}
                className="hover:opacity-70"
                aria-label={`Remove ${tag.label}`}
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      <input
        value={input}
        maxLength={3}
        disabled={disabled}
        onChange={(e) => setInput(e.target.value.toUpperCase().slice(0, 3))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (filtered.length === 1) addTag(filtered[0]);
            else if (canCreate) void handleCreate();
          }
        }}
        placeholder="3 letters, e.g. WOO"
        className="w-full text-sm focus:outline-none disabled:bg-transparent"
      />
      {input && !disabled && (
        <div className="flex flex-wrap gap-2 mt-2">
          {filtered.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => addTag(tag)}
              className="px-3 py-1 rounded-full text-xs font-medium border border-gray-200 hover:border-[#A00000] hover:text-[#A00000]"
            >
              {tag.label}
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={creating}
              className="px-3 py-1 rounded-full text-xs font-medium bg-[#FFF1F2] text-[#E11D48] disabled:opacity-60"
            >
              {creating ? "Creating…" : `+ Create "${tagLabel}"`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
