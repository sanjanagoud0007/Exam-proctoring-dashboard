import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import { useProctoring } from "../hooks/useProctoring";

vi.mock("../services/api", () => ({
  default: {
    post: vi.fn().mockResolvedValue({ data: { warning: true, count: 1, threshold: 3 } }),
  },
}));

function TestHarness(props) {
  useProctoring(props);
  return <div data-testid="harness" />;
}

describe("useProctoring hook", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reports tab_switch on visibilitychange, window_blur while visible, webcam_lost on track ended, and stops tracks on unmount", () => {
    const emitted = [];
    const fakeSocket = {
      connected: true,
      on: vi.fn(),
      off: vi.fn(),
      timeout: () => ({
        emit: (event, payload, cb) => {
          emitted.push({ event, payload });
          cb?.(null, { warning: true, count: emitted.length, threshold: 3 });
        },
      }),
      emit: vi.fn(),
    };

    const listeners = {};
    const track = {
      readyState: "live",
      muted: false,
      stop: vi.fn(),
      addEventListener: (ev, fn) => {
        listeners[ev] = fn;
      },
      removeEventListener: vi.fn(),
    };
    const mediaStream = {
      getVideoTracks: () => [track],
      getTracks: () => [track],
    };

    const { unmount } = render(
      <TestHarness
        enabled
        attemptId="att-1"
        examId="ex-1"
        socket={fakeSocket}
        mediaStream={mediaStream}
        requestFullscreen={false}
      />
    );

    // 1. Tab switch -> tab_switch
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(emitted.at(-1)?.payload?.type).toBe("tab_switch");

    // Advance past client debounce (1000 ms)
    act(() => {
      vi.advanceTimersByTime(1200);
    });

    // 2. Window blur while visible -> window_blur
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    act(() => {
      window.dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(100);
    });
    expect(emitted.at(-1)?.payload?.type).toBe("window_blur");

    act(() => {
      vi.advanceTimersByTime(1200);
    });

    // 3. Video track ended -> webcam_lost
    track.readyState = "ended";
    act(() => {
      listeners.ended?.();
    });
    expect(emitted.at(-1)?.payload?.type).toBe("webcam_lost");

    // 4. Unmount stops tracks and cleans up track listeners
    unmount();
    expect(track.stop).toHaveBeenCalled();
    expect(track.removeEventListener).toHaveBeenCalled();
  });
});
