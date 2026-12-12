import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { type Offline, OfflineContext } from "./context.ts";
import { UpdatePrompt } from "./UpdatePrompt.tsx";

function renderAt(path: string, available: boolean, apply = vi.fn()) {
  const value: Offline = {
    state: "ready",
    online: true,
    progress: { done: 1, total: 1 },
    update: { available, apply },
  };
  render(
    <MemoryRouter initialEntries={[path]}>
      <OfflineContext value={value}>
        <UpdatePrompt />
      </OfflineContext>
    </MemoryRouter>,
  );
  return apply;
}

describe("UpdatePrompt", () => {
  it("stays hidden without a new version", () => {
    renderAt("/", false);

    expect(screen.queryByText("Nieuwe versie beschikbaar")).toBeNull();
  });

  it("offers to reload when a new version is waiting", async () => {
    const apply = renderAt("/recept/appeltaartje", true);

    expect(screen.getByRole("status").textContent).toContain("Nieuwe versie beschikbaar");
    await userEvent.click(screen.getByRole("button", { name: "Vernieuwen" }));

    expect(apply).toHaveBeenCalledOnce();
  });

  it("can be put off until the next visit", async () => {
    const apply = renderAt("/", true);

    await userEvent.click(screen.getByRole("button", { name: "Later" }));

    expect(screen.queryByText("Nieuwe versie beschikbaar")).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it.each(["/nieuw", "/recept/appeltaartje/bewerken", "/beheer", "/recept/appeltaartje/koken"])(
    "waits while editing on %s",
    (path) => {
      renderAt(path, true);

      expect(screen.queryByText("Nieuwe versie beschikbaar")).toBeNull();
    },
  );
});
