import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { type Offline, OfflineContext } from "./context.ts";
import { buildLabel, VersionLine } from "./VersionLine.tsx";

function renderLine(available: boolean, apply = vi.fn()) {
  const value: Offline = {
    state: "ready",
    online: true,
    progress: { done: 1, total: 1 },
    update: { available, apply },
  };
  render(
    <OfflineContext value={value}>
      <VersionLine />
    </OfflineContext>,
  );
  return apply;
}

describe("buildLabel", () => {
  it("shows the short sha and the build time in Amsterdam", () => {
    expect(buildLabel("223d956", "2026-12-13T08:31:00.000Z")).toBe("Versie 223d956 · 13 dec 09:31");
    expect(buildLabel("abc1234", "2026-07-01T22:05:00.000Z")).toBe("Versie abc1234 · 2 jul 00:05");
  });
});

describe("VersionLine", () => {
  it("shows the version of this build", () => {
    renderLine(false);

    expect(screen.getByText(/^Versie \w+ · \d{1,2} \w{3} \d{2}:\d{2}$/)).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers the waiting update", async () => {
    const apply = renderLine(true);

    await userEvent.click(screen.getByRole("button", { name: "Nieuwe versie klaar · Vernieuwen" }));

    expect(apply).toHaveBeenCalledOnce();
  });
});
