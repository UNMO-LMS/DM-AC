import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BallooningSvgOverlay } from "./BallooningSvgOverlay";

describe("BallooningSvgOverlay", () => {
  it("calls onSelectRef when balloon clicked", async () => {
    const onSelect = vi.fn();
    render(
      <BallooningSvgOverlay
        width={800}
        height={600}
        balloons={[
          {
            ref: 2,
            rowId: 10,
            cx: 100,
            cy: 100,
            radius: 14,
            anchorX: 140,
            anchorY: 120,
            generated: false,
            printed: true,
          },
        ]}
        selectedRef={null}
        onSelectRef={onSelect}
      />
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Balloon 2" }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });
});
