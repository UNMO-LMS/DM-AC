import { useState } from "react";
import { Popover } from "antd";
import { Check, ChevronDown, Filter } from "lucide-react";
import { StatusIcon } from "./StatusIcon";
import type { Status } from "./types";
import { STATUS_LABEL, STATUS_ORDER } from "./data";

type Props = {
  value: Status[];
  counts: Record<Status, number>;
  onChange: (next: Status[]) => void;
};

export function StatusFilter({ value, counts, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const all = value.length === STATUS_ORDER.length;
  const label =
    value.length === 0 ? "Status" : value.length === 1 ? STATUS_LABEL[value[0]] : `Status (${value.length} selected)`;

  const toggle = (s: Status) => onChange(value.includes(s) ? value.filter((v) => v !== s) : [...value, s]);

  const content = (
    <div className="mpf" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <div className="mpf__list" role="group" aria-label="Filter by status">
        {STATUS_ORDER.map((s) => {
          const on = value.includes(s);
          return (
            <button
              key={s}
              type="button"
              role="checkbox"
              aria-checked={on}
              className={`mpf__item mpf__item--${s}`}
              onClick={() => toggle(s)}
            >
              <StatusIcon status={s} size={16} />
              <span className="mpf__label">{STATUS_LABEL[s]}</span>
              <span className="mpf__count">{counts[s]}</span>
              <Check size={15} className="mpf__check" aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <div className="mpf__foot">
        <button type="button" className="mpf__action" onClick={() => onChange(all ? [] : [...STATUS_ORDER])}>
          {all ? "Deselect All" : "Select All"}
        </button>
        <button
          type="button"
          className="mpf__action mpf__action--clear"
          disabled={!value.length}
          onClick={() => onChange([])}
        >
          Clear Filter
        </button>
      </div>
    </div>
  );

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      content={content}
      trigger="click"
      placement="bottomLeft"
      arrow={false}
      classNames={{ root: "mpf-pop" }}
    >
      <button
        type="button"
        className={`mpf-trigger${value.length ? " is-on" : ""}`}
        aria-expanded={open}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        <Filter size={14} aria-hidden="true" />
        {label}
        <ChevronDown size={14} className="mpf-trigger__chev" aria-hidden="true" />
      </button>
    </Popover>
  );
}
