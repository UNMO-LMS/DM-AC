import { Button, Checkbox, Popover } from "antd";
import { ChevronDown, Filter } from "lucide-react";
import type { Status } from "./types";
import { STATUS_LABEL, STATUS_ORDER } from "./data";

type Props = {
  value: Status[];
  counts: Record<Status, number>;
  onChange: (next: Status[]) => void;
};

export function StatusFilter({ value, counts, onChange }: Props) {
  const all = value.length === STATUS_ORDER.length;
  const label =
    value.length === 0 ? "Status" : value.length === 1 ? STATUS_LABEL[value[0]] : `Status (${value.length} selected)`;

  const content = (
    <div style={{ width: 220 }}>
      <Checkbox.Group value={value} onChange={(next) => onChange(next as Status[])}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {STATUS_ORDER.map((s) => (
            <Checkbox key={s} value={s}>
              {STATUS_LABEL[s]} ({counts[s]})
            </Checkbox>
          ))}
        </div>
      </Checkbox.Group>
      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #e5e7eb", marginTop: 10, paddingTop: 8 }}>
        <Button type="text" size="small" onClick={() => onChange(all ? [] : [...STATUS_ORDER])}>
          {all ? "Deselect All" : "Select All"}
        </Button>
        <Button type="text" size="small" danger disabled={!value.length} onClick={() => onChange([])}>
          Clear Filter
        </Button>
      </div>
    </div>
  );

  return (
    <Popover content={content} trigger="click" placement="bottomLeft">
      <button
        type="button"
        style={{
          alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 8,
          padding: "7px 14px", borderRadius: 8, cursor: "pointer", font: "inherit", fontSize: 13, fontWeight: 600,
          color: "#eef2f9", background: value.length ? "#1a2a4a" : "transparent",
          border: `1px ${value.length ? "solid" : "dashed"} #4b6cb0`,
        }}
      >
        <Filter size={14} />
        {label}
        <ChevronDown size={14} />
      </button>
    </Popover>
  );
}