import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useNewVersion } from "./update.ts";

class FakeContainer extends EventTarget {
  controller: object | null = null;

  takeOver() {
    this.controller = {};
    this.dispatchEvent(new Event("controllerchange"));
  }
}

function withContainer(container: FakeContainer) {
  Object.defineProperty(navigator, "serviceWorker", { value: container, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("useNewVersion", () => {
  it("stays quiet when the first service worker takes over the page", () => {
    const container = new FakeContainer();
    withContainer(container);
    const { result } = renderHook(() => useNewVersion());

    act(() => container.takeOver());

    expect(result.current).toBe(false);
  });

  it("reports a new version when a newer worker replaces the one that served the page", () => {
    const container = new FakeContainer();
    container.controller = {};
    withContainer(container);
    const { result } = renderHook(() => useNewVersion());

    act(() => container.takeOver());

    expect(result.current).toBe(true);
  });

  it("reports one after the first install was followed by an update", () => {
    const container = new FakeContainer();
    withContainer(container);
    const { result } = renderHook(() => useNewVersion());

    act(() => container.takeOver());
    act(() => container.takeOver());

    expect(result.current).toBe(true);
  });
});
