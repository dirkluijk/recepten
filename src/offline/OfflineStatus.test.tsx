import { render, screen } from "@testing-library/react";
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
  it("shows progress while saving for offline use", () => {
    renderWith("preparing", true, 5);

    expect(screen.getByRole("status").textContent).toBe("5 van 12 offline");
  });

  it("says when everything is ready", () => {
    renderWith("ready");

    expect(screen.getByRole("status").textContent).toContain("Offline klaar");
    expect(screen.getByRole("status").textContent).toContain(
      "Alle 12 recepten staan klaar voor offline gebruik.",
    );
  });

  it("shows the offline state and the banner without a network", () => {
    renderWith("ready", false);

    const statuses = screen.getAllByRole("status").map((status) => status.textContent);
    expect(statuses[0]).toBe("Offline");
    expect(statuses[1]).toContain("Je bent offline.");
  });

  it("reports a failure and stays quiet without service worker support", () => {
    const failed = renderWith("failed");
    expect(screen.getByRole("status").textContent).toBe("Offline bewaren mislukt");
    failed.unmount();

    const { container } = renderWith("unsupported");
    expect(container.textContent).toBe("");
  });
});
