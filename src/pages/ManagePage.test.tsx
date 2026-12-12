import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ManagePage", () => {
  it("adds a chapter and renames a label", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      calls.push({
        method: init.method ?? "GET",
        url,
        body: JSON.parse(String(init.body ?? "null")),
      });
      return new Response(JSON.stringify({ slug: "x" }), { status: 200 });
    });
    renderApp("/beheer", undefined, { editor: "editor" });

    await userEvent.type(screen.getByLabelText("Nieuw hoofdstuk"), "Bijgerechten");
    await userEvent.click(screen.getByRole("button", { name: "Hoofdstuk" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: "POST",
      url: "/api/edit/chapters",
      body: { name: "Bijgerechten", color: "indigo" },
    });
    expect((await screen.findByRole("status")).textContent).toBe("Hoofdstuk toegevoegd.");

    const name = screen.getByLabelText("Naam van Mager");
    await userEvent.clear(name);
    await userEvent.type(name, "Licht");
    const row = name.closest("li") as HTMLElement;
    await userEvent.click(row.querySelector("button.button") as HTMLElement);
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toEqual({
      method: "PUT",
      url: "/api/edit/labels/mager",
      body: { name: "Licht", icon: "feather", allowsPossible: false },
    });
  });

  it("keeps chapters with recipes from being removed", () => {
    renderApp("/beheer", undefined, { editor: "editor" });

    const desserts = screen.getByLabelText("Naam van Desserts").closest("li") as HTMLElement;
    const remove = [...desserts.querySelectorAll("button")].find(
      (b) => b.textContent === "Verwijder",
    );
    expect(remove?.disabled).toBe(true);
  });
});
