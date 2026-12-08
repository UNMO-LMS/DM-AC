import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BallooningRunFeed } from "./BallooningRunFeed";
import type { RunFeedMessage } from "./ballooningTypes";

describe("BallooningRunFeed", () => {
  it("renders agent and user messages and retry", async () => {
    const messages: RunFeedMessage[] = [
      { id: "u", role: "user", text: "Drawing attached", kind: "ok", fileName: "x.pdf" },
      { id: "f", role: "agent", text: "Timed out", kind: "warn", retry: true },
    ];
    const onRetry = vi.fn();
    render(<BallooningRunFeed messages={messages} onRetry={onRetry} />);
    expect(screen.getByTestId("feed-user-message")).toBeTruthy();
    expect(screen.getByTestId("feed-agent-message")).toBeTruthy();
    expect(screen.getByText("x.pdf")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Retry extraction/i }));
    expect(onRetry).toHaveBeenCalled();
  });
});
