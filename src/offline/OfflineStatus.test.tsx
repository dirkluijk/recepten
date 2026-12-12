import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OfflineContext, type OfflineState } from "./context.ts";
import { OfflineBanner, OfflineIndicator } from "./OfflineStatus.tsx";

function renderWith(state: OfflineState, online = true, done = 12) {
  return render(
    <OfflineContext
      value={{
        state,
        online,
        progress: { done, total: 12 },
        update: { available: false, apply: () => {} },
      }}
    >
      <OfflineIndicator />
      <OfflineBanner />
    </OfflineContext>,
  );
}

describe("offline status", () => {
  it("stays out of sight while online, whatever the cache does", () => {
    for (const state of ["preparing", "ready", "failed", "unsupported"] as const) {
      const { container, unmount } = renderWith(state);
      expect(container.textContent).toBe("");
      unmount();
    }
  });

  it("shows the offline state and the banner without a network", () => {
    renderWith("ready", false);

    const statuses = screen.getAllByRole("status").map((status) => status.textContent);
    expect(statuses[0]).toBe("Offline");
    expect(statuses[1]).toContain("Je bent offline.");
  });

  it("goes away when the network comes back", async () => {
    const value = (online: boolean) => ({
      state: "ready" as const,
      online,
      progress: { done: 12, total: 12 },
      update: { available: false, apply: () => {} },
    });
    const { rerender } = render(
      <OfflineContext value={value(false)}>
        <OfflineIndicator />
      </OfflineContext>,
    );
    expect(screen.getByRole("status").textContent).toBe("Offline");

    rerender(
      <OfflineContext value={value(true)}>
        <OfflineIndicator />
      </OfflineContext>,
    );
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
});
