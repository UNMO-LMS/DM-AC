import { useState } from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

type RouteOption = { value: string; label: string; description: string };

const options: RouteOption[] = [
  { value: "scout", label: "Scout pass", description: "First scan before the sprint opens up" },
  { value: "transit", label: "Transit window", description: "Tighter route through the midfield line" },
  { value: "deep", label: "Deep field", description: "Longer view with less traffic around it" },
];

export default function ComboboxDemo() {
  const [value, setValue] = useState<RouteOption | null>(options[1]);

  return (
    <div className="w-full max-w-sm">
      <Combobox items={options} value={value} onValueChange={setValue}>
        <ComboboxInput label="Pick a route" placeholder="Search routes..." />
        <ComboboxContent>
          <ComboboxEmpty>No route matches that query.</ComboboxEmpty>
          <ComboboxList>
            {(option: RouteOption) => (
              <ComboboxItem key={option.value} value={option} description={option.description}>
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}