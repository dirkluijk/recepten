import { beforeEach, describe, expect, it, vi } from "vitest";
import html from "../../index.html?raw";

const code = /<script id="recover">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

function load() {
  const target = new EventTarget();
  const location = { reload: vi.fn() };
  new Function("addEventListener", "location", code)(
    target.addEventListener.bind(target),
    location,
  );
  return { target, reload: location.reload };
}

function failedScript(type: string): Event {
  const script = document.createElement("script");
  script.type = type;
  const event = new Event("error");
  Object.defineProperty(event, "target", { value: script });
  return event;
}

beforeEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});

describe("the recovery script in index.html", () => {
  it("is there", () => {
    expect(code).toContain("location.reload");
  });

  it("reloads once when the app's module script fails to load", () => {
    const { target, reload } = load();

    target.dispatchEvent(failedScript("module"));
    target.dispatchEvent(failedScript("module"));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload again right after a reload, so a lasting failure cannot loop", () => {
    load().target.dispatchEvent(failedScript("module"));
    const second = load();

    second.target.dispatchEvent(failedScript("module"));

    expect(second.reload).not.toHaveBeenCalled();
  });

  it("tries again a minute later", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-15T08:00:00Z") });
    load().target.dispatchEvent(failedScript("module"));
    vi.setSystemTime(Date.parse("2026-12-15T08:01:01Z"));
    const later = load();

    later.target.dispatchEvent(failedScript("module"));

    expect(later.reload).toHaveBeenCalledTimes(1);
  });

  it("reloads when Vite fails to preload a chunk, and stops the error", () => {
    const { target, reload } = load();
    const event = new Event("vite:preloadError", { cancelable: true });

    target.dispatchEvent(event);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it("ignores other failing scripts and images", () => {
    const { target, reload } = load();

    target.dispatchEvent(failedScript("text/javascript"));
    const image = new Event("error");
    Object.defineProperty(image, "target", { value: document.createElement("img") });
    target.dispatchEvent(image);

    expect(reload).not.toHaveBeenCalled();
  });
});
