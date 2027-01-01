import { Headphones, Sparkles } from "lucide-react";
import "./supportSwitch.css";

export function ModeSwitch({ support, disabled, onChange }: {
  support: boolean;
  disabled?: boolean;
  onChange: (support: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={support}
      aria-label="Live Support"
      title={support ? "Switch to AI Assistant" : "Switch to Live Support"}
      disabled={disabled}
      onClick={() => onChange(!support)}
      className={`ms-track ${support ? "ms-on" : ""}`}
    >
      <span className="ms-knob" aria-hidden />
      <span className="ms-option ms-ai"><i className="ms-led" />AI</span>
      <span className="ms-option ms-live"><i className="ms-led" />Support</span>
    </button>
  );
}

const SUGGESTIONS = [
  "I need help with a job or work order",
  "Inventory quantity looks wrong",
  "I cannot find a sales order",
  "I am getting an error on this screen",
];

export function SupportSuggestions({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="ms-chips" role="group" aria-label="Suggested questions">
      {SUGGESTIONS.map((text) => (
        <button key={text} type="button" className="ms-chip" onClick={() => onPick(text)}>
          <Headphones className="w-3 h-3 shrink-0" />
          {text}
        </button>
      ))}
    </div>
  );
}

export function AskAiButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="sc-row flex justify-end">
      <button type="button" className="ms-ask" onClick={onClick}>
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        Ask AI Assistant
      </button>
    </div>
  );
}