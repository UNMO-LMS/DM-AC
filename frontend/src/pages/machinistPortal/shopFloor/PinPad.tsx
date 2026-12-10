interface Props {
  disabled: boolean;
  onDigit: (digit: string) => void;
  onClear: () => void;
  onDelete: () => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function PinPad({ disabled, onDigit, onClear, onDelete }: Props) {
  return (
    <div className="pad" role="group" aria-label="PIN keypad">
      {KEYS.map((k) => (
        <button key={k} type="button" className="key" disabled={disabled} onClick={() => onDigit(k)}>
          {k}
        </button>
      ))}
      <button type="button" className="key key--small" disabled={disabled} onClick={onClear}>
        Clear
      </button>
      <button type="button" className="key" disabled={disabled} onClick={() => onDigit("0")}>
        0
      </button>
      <button type="button" className="key key--small" disabled={disabled} onClick={onDelete}>
        Del
      </button>
    </div>
  );
}
