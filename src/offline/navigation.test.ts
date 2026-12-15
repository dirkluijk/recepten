import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPage } from "./navigation.ts";

const shell = new Response("cached shell");
const match = vi.fn();

function network(respond: (resolve: (r: Response) => void, reject: (e: Error) => void) => void) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(respond)),
  );
}

const open = () => openPage({ request: new Request("https://recepten.example.test/weekmenu") });

beforeEach(() => {
  vi.useFakeTimers();
  match.mockReset().mockResolvedValue(shell);
  vi.stubGlobal("caches", { match });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("openPage", () => {
  it("serves the page from the network when it answers in time", async () => {
    network((resolve) => setTimeout(() => resolve(new Response("fresh")), 2900));

    const page = open();
    await vi.advanceTimersByTimeAsync(2900);

    expect(await (await page).text()).toBe("fresh");
    expect(match).not.toHaveBeenCalled();
  });

  it("opens the precached shell after 3 seconds on a slow network", async () => {
    network(() => {});

    const page = open();
    await vi.advanceTimersByTimeAsync(3000);

    expect(await page).toBe(shell);
    expect(match).toHaveBeenCalledWith(expect.stringMatching(/\/index\.html$/), {
      ignoreSearch: true,
    });
  });

  it("opens the precached shell at once when offline", async () => {
    network((_resolve, reject) => reject(new TypeError("Failed to fetch")));

    expect(await open()).toBe(shell);
  });

  it("keeps waiting for the network when there is no cached shell", async () => {
    match.mockResolvedValue(undefined);
    network((resolve) => setTimeout(() => resolve(new Response("slow")), 8000));

    const page = open();
    await vi.advanceTimersByTimeAsync(8000);

    expect(await (await page).text()).toBe("slow");
  });

  it("fails like the network when offline without a cached shell", async () => {
    match.mockResolvedValue(undefined);
    network((_resolve, reject) => reject(new TypeError("Failed to fetch")));

    expect((await open()).type).toBe("error");
  });
});
