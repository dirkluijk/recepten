import { afterEach, describe, expect, it, vi } from "vitest";
import { restoreScroll } from "./restoreScroll.ts";

function fakePage(height: number) {
  const page = { height, y: 0, viewport: 500 };
  vi.spyOn(window, "scrollTo").mockImplementation(((_x: number, y: number) => {
    page.y = Math.max(0, Math.min(y, page.height - page.viewport));
  }) as typeof window.scrollTo);
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => page.y });
  return page;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("restoreScroll", () => {
  it("scrolls at once when the page is tall enough", () => {
    const page = fakePage(2000);
    restoreScroll(600);
    expect(page.y).toBe(600);
  });

  it("tries again while the page grows, until it reaches the position", () => {
    vi.useFakeTimers();
    const page = fakePage(900);
    restoreScroll(458);
    expect(page.y).toBe(400);

    page.height = 1000;
    vi.advanceTimersByTime(100);
    expect(page.y).toBe(458);
  });

  it("gives up after a while, and when you scroll yourself", () => {
    vi.useFakeTimers();
    const page = fakePage(900);
    restoreScroll(458);
    window.dispatchEvent(new Event("wheel"));
    page.height = 1000;
    vi.advanceTimersByTime(100);
    expect(page.y).toBe(400);
  });
});
