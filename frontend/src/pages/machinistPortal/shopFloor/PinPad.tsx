import { useEffect, useState } from "react";

interface Props {
  disabled: boolean;
  onDigit: (digit: string) => void;
  onClear: () => void;
  onDelete: () => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function PinPad({ disabled, onDigit, onClear, onDelete }: Props) {
  // Physical keyboard dabane par screen wali key bhi dabti hai
  const [pressed, setPressed] = useState("");

  useEffect(() => {
    if (disabled) return;
    const nameOf = (key: string) => (key === "Backspace" ? "Del" : key === "Escape" ? "Clear" : key);
    const down = (e: KeyboardEvent) => setPressed(nameOf(e.key));
    const up = () => setPressed("");
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", up);
      setPressed("");
    };
  }, [disabled]);

  const press = (name: string) => (pressed === name ? " is-pressed" : "");

  return (
    <div className="pad" role="group" aria-label="PIN keypad">
      {KEYS.map((k) => (
        <button key={k} type="button" className={`key${press(k)}`} disabled={disabled} onClick={() => onDigit(k)}>
          {k}
        </button>
      ))}
      <button type="button" className={`key key--small${press("Clear")}`} disabled={disabled} onClick={onClear}>
        Clear
      </button>
      <button type="button" className={`key${press("0")}`} disabled={disabled} onClick={() => onDigit("0")}>
        0
      </button>
      <button type="button" className={`key key--small${press("Del")}`} disabled={disabled} onClick={onDelete}>
        Del
      </button>
    </div>
  );
}
