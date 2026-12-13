import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MenuIdea } from "../../shared/types.ts";
import { renderApp } from "../test/render.tsx";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function serve(ideas: MenuIdea[]) {
  const calls: Call[] = [];
  let next = 100;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method ?? "GET", url, body });
    if (url === "/api/menu/ideas" && init.method === "POST") {
      const { kind, items } = body as { kind: MenuIdea["kind"]; items: Omit<MenuIdea, "id">[] };
      const added = items.map((item) => ({ ...item, id: next++, kind }));
      ideas.push(...added);
      return Response.json(added, { status: 201 });
    }
    if (url === "/api/menu/ideas") return Response.json(ideas);
    if (url === "/api/menu/freezer") return Response.json([]);
    return Response.json({ id: 1 });
  });
  return calls;
}

const ideas = (): MenuIdea[] => [
  { id: 1, kind: "idea", text: "Pho", url: null, planned: null },
  {
    id: 2,
    kind: "idea",
    text: "Shakshuka",
    url: "https://www.example.test/shakshuka",
    planned: "2026-12-16",
  },
  { id: 3, kind: "easy", text: "Hamburgers", url: null, planned: null },
];

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("InspirationPage", () => {
  it("shows ideas and easy dishes in their own section", async () => {
    serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    const tabs = screen.getByRole("navigation", { name: "Weekmenu" });
    expect(
      within(tabs).getByRole("link", { name: "Inspiratie" }).getAttribute("aria-current"),
    ).toBe("page");
    const idea = await screen.findByRole("region", { name: "Ideetjes" });
    expect(
      within(idea)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Pho", "Shakshukaexample.testwo 16"]);
    expect(
      within(idea).getByRole("img", { name: "Gepland op woensdag 16 december" }),
    ).toBeDefined();
    expect(within(idea).getByRole("link", { name: "example.test" }).getAttribute("href")).toBe(
      "https://www.example.test/shakshuka",
    );
    const easy = screen.getByRole("region", { name: "Makkelijk" });
    expect(
      within(easy)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Hamburgers"]);
  });

  it("adds an idea with Enter and keeps the field ready for the next", async () => {
    const calls = serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });
    const field = await screen.findByRole("textbox", { name: "Nieuw ideetje" });

    await userEvent.type(field, "Bibimbap{Enter}");

    await waitFor(() =>
      expect(calls.find((call) => call.method === "POST")?.body).toEqual({
        kind: "idea",
        items: [{ text: "Bibimbap", url: null }],
      }),
    );
    const section = screen.getByRole("region", { name: "Ideetjes" });
    expect(await within(section).findByText("Bibimbap")).toBeDefined();
    expect(field).toHaveProperty("value", "");
    expect(document.activeElement).toBe(field);
  });

  it("pastes a list in one request and skips items already on it", async () => {
    const calls = serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });
    const easy = await screen.findByRole("region", { name: "Makkelijk" });

    await userEvent.click(within(easy).getByRole("button", { name: "Plak een lijst" }));
    const sheet = screen.getByRole("dialog", { name: "Plak een lijst" });
    expect(
      within(sheet).getByRole("button", { name: "Makkelijk" }).getAttribute("aria-pressed"),
    ).toBe("true");
    await userEvent.click(within(sheet).getByRole("textbox"));
    await userEvent.paste("☐ Shoarma pita\n☐ hamburgers\n\n☐ Wraps met kip");
    expect(within(sheet).getByText("2 regels worden:")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 2 toe" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.filter((call) => call.method === "POST")).toEqual([
      {
        method: "POST",
        url: "/api/menu/ideas",
        body: {
          kind: "easy",
          items: [
            { text: "Shoarma pita", url: null },
            { text: "Wraps met kip", url: null },
          ],
        },
      },
    ]);
    expect(await within(easy).findByText("Wraps met kip")).toBeDefined();
  });

  it("edits and removes an idea in its sheet", async () => {
    const calls = serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Pas Pho aan" }));
    let sheet = screen.getByRole("dialog", { name: "Ideetje" });
    const text = within(sheet).getByRole("textbox", { name: "Gerecht" });
    await userEvent.clear(text);
    await userEvent.type(text, "Pho met kip");
    await userEvent.type(
      within(sheet).getByRole("textbox", { name: "Link" }),
      "https://example.test/pho",
    );
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")).toEqual({
        method: "PUT",
        url: "/api/menu/ideas/1",
        body: { kind: "idea", text: "Pho met kip", url: "https://example.test/pho" },
      }),
    );

    await userEvent.click(await screen.findByRole("button", { name: "Pas Hamburgers aan" }));
    sheet = screen.getByRole("dialog", { name: "Makkelijk gerecht" });
    expect(within(sheet).queryByRole("textbox", { name: "Link" })).toBeNull();
    await userEvent.click(within(sheet).getByRole("button", { name: "Verwijder" }));
    await waitFor(() =>
      expect(calls.find((call) => call.method === "DELETE")?.url).toBe("/api/menu/ideas/3"),
    );
  });

  it("asks visitors to log in and brings them back here", async () => {
    const calls = serve(ideas());
    const requestEdit = vi.fn();
    renderApp("/weekmenu/inspiratie", undefined, { editor: "anonymous", requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(requestEdit).toHaveBeenCalledWith("/weekmenu/inspiratie");
    expect(calls).toHaveLength(0);
  });
});
