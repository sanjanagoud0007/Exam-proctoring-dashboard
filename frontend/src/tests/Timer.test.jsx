import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import Timer from "../components/Timer";

describe("Timer component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("computes remaining time from server deadlineAt + serverOffsetMs and fires onExpire once", () => {
    const baseNow = new Date("2026-01-01T10:00:00.000Z").getTime();
    vi.setSystemTime(baseNow);

    // Server clock is 5s ahead; deadline is 10s from server clock -> 5s left
    const deadlineAt = new Date(baseNow + 10_000).toISOString();
    const serverOffsetMs = 5_000;
    const onExpire = vi.fn();

    render(
      <Timer
        deadlineAt={deadlineAt}
        serverOffsetMs={serverOffsetMs}
        onExpire={onExpire}
      />
    );

    expect(screen.getByTestId("exam-timer")).toHaveTextContent("0:05");
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByTestId("exam-timer")).toHaveTextContent("0:00");
    expect(onExpire).toHaveBeenCalledTimes(1);

    // Additional ticks do not re-trigger onExpire
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
