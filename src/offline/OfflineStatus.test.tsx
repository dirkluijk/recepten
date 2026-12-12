import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OfflineContext, type OfflineState } from "./context.ts";
import { OfflineBanner, OfflineReady } from "./OfflineStatus.tsx";

function renderWith(state: OfflineState, online: boolean) {
  return render(
    <OfflineContext value={{ state, online }}>
      <OfflineBanner />
      <OfflineReady count={12} />
    </OfflineContext>,
  );
}

describe("offline status", () => {
  it("says when everything is ready for offline use", () => {
    renderWith("ready", true);

    expect(screen.getByText("Alle 12 recepten staan klaar voor offline gebruik")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows a banner while offline", () => {
    renderWith("ready", false);

    expect(screen.getByRole("status").textContent).toContain("Je bent offline");
  });

  it("shows progress and failure, and nothing without service worker support", () => {
    const { unmount } = renderWith("preparing", true);
    expect(screen.getByText(/bewaren voor offline/)).toBeDefined();
    unmount();

    const failed = renderWith("failed", true);
    expect(screen.getByText(/niet gelukt/)).toBeDefined();
    failed.unmount();

    const { container } = renderWith("unsupported", true);
    expect(container.textContent).toBe("");
  });
});
