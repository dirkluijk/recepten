import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";

const stored = [
  {
    id: 2,
    eatenOn: "2026-12-14",
    reaction: null,
    text: "Minder chili.",
    visibility: "private",
    author: "Sam",
    mine: false,
    createdAt: "",
    updatedAt: "",
  },
  {
    id: 1,
    eatenOn: "2026-12-10",
    reaction: "😋",
    text: "Lekker met extra limoen.",
    visibility: "private",
    author: "Dirk",
    mine: true,
    createdAt: "",
    updatedAt: "",
  },
];

function serve() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (url === "/api/edit/recipes/linzencurry/comments" && (init.method ?? "GET") === "GET")
      return Response.json(stored);
    if (init.method === "POST") return Response.json({ id: 3 }, { status: 201 });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    if (init.method === "PUT") return Response.json({ ok: true });
    return Response.json({});
  });
  return calls;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T19:00:00"));
});

const scrollIntoView = Element.prototype.scrollIntoView;

afterEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("comments on a recipe", () => {
  it("show editors the log with date, name, reaction and text", async () => {
    serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    const items = await within(section).findAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Minder chili."),
      expect.stringContaining("Lekker met extra limoen."),
    ]);
    expect(items[0]?.textContent).toContain("Sam");
    expect(items[1]?.textContent).toContain("😋");
    expect(within(items[0] as HTMLElement).queryByRole("button", { name: /Verwijder/ })).toBeNull();
    expect(
      within(items[1] as HTMLElement).getByRole("button", { name: "Verwijder opmerking" }),
    ).toBeDefined();
  });

  it("scroll into view once they are loaded, when a notification opened them", async () => {
    serve();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderApp("/recept/linzencurry#opmerkingen", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    await within(section).findAllByRole("listitem");
    await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
    expect(scroll.mock.contexts[0]).toBe(section);
  });

  it("leave the scroll position alone without the hash", async () => {
    serve();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await within(await screen.findByRole("region", { name: "Opmerkingen" })).findAllByRole(
      "listitem",
    );
    expect(scroll).not.toHaveBeenCalled();
  });

  it("add a comment with today's date and an optional reaction", async () => {
    const calls = serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    expect(within(section).getByLabelText("Gegeten op")).toHaveProperty("value", "2026-12-16");
    await userEvent.click(within(section).getByRole("button", { name: "Goed" }));
    await userEvent.type(within(section).getByLabelText("Opmerking"), "Volgende keer dubbel.");
    await userEvent.click(within(section).getByRole("button", { name: "Voeg toe" }));

    await waitFor(() => expect(calls.some((call) => call.method === "POST")).toBe(true));
    expect(calls.find((call) => call.method === "POST")).toEqual({
      method: "POST",
      url: "/api/edit/recipes/linzencurry/comments",
      body: { eatenOn: "2026-12-16", reaction: "👍", text: "Volgende keer dubbel." },
    });
  });

  it("keep what was typed when saving fails", async () => {
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (init.method === "POST") {
        return Response.json({ error: "Schrijf iets op." }, { status: 400 });
      }
      return url.includes("/comments") ? Response.json([]) : Response.json({});
    });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    await userEvent.click(within(section).getByRole("button", { name: "Goed" }));
    await userEvent.type(within(section).getByLabelText("Opmerking"), "Niet kwijtraken.");
    await userEvent.click(within(section).getByRole("button", { name: "Voeg toe" }));

    expect((await within(section).findByRole("alert")).textContent).toBe("Schrijf iets op.");
    expect(within(section).getByLabelText("Opmerking")).toHaveProperty("value", "Niet kwijtraken.");
    expect(within(section).getByRole("button", { name: "Goed" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("edit one's own comment in place, with save and cancel", async () => {
    const calls = serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    await within(section).findAllByRole("listitem");
    const mine = () => within(section).getAllByRole("listitem")[1] as HTMLElement;
    expect(document.activeElement).toBe(document.body);
    await userEvent.click(within(mine()).getByRole("button", { name: "Bewerk opmerking" }));
    const text = within(mine()).getByLabelText("Opmerking");
    expect(text).toHaveProperty("value", "Lekker met extra limoen.");
    expect(document.activeElement).toBe(text);
    expect(within(mine()).getByLabelText("Gegeten op")).toHaveProperty("value", "2026-12-10");
    expect(
      within(mine()).getByRole("button", { name: "Heerlijk" }).getAttribute("aria-pressed"),
    ).toBe("true");

    await userEvent.keyboard("{Escape}");
    expect(within(mine()).queryByLabelText("Opmerking")).toBeNull();
    expect(mine().textContent).toContain("Lekker met extra limoen.");
    expect(document.activeElement).toBe(
      within(mine()).getByRole("button", { name: "Bewerk opmerking" }),
    );

    await userEvent.click(within(mine()).getByRole("button", { name: "Bewerk opmerking" }));
    const again = within(mine()).getByLabelText("Opmerking");
    await userEvent.clear(again);
    await userEvent.type(again, "Met limoen en koriander.");
    await userEvent.click(within(mine()).getByRole("button", { name: "Twijfel" }));
    await userEvent.click(within(mine()).getByRole("button", { name: "Bewaar" }));

    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    expect(calls.find((call) => call.method === "PUT")).toEqual({
      method: "PUT",
      url: "/api/edit/comments/1",
      body: { eatenOn: "2026-12-10", reaction: "🤔", text: "Met limoen en koriander." },
    });
  });

  it("offer no edit or delete on another editor's comment", async () => {
    serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    const theirs = (await within(section).findAllByRole("listitem"))[0] as HTMLElement;
    expect(within(theirs).queryByRole("button")).toBeNull();
  });

  it("name the reactions in words for screen readers", async () => {
    serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    const mine = (await within(section).findAllByRole("listitem"))[1] as HTMLElement;
    expect(within(mine).getByRole("img", { name: "Heerlijk" })).toBeDefined();
    const form = within(section).getByRole("group", { name: "Reactie" });
    expect(
      within(form)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Heerlijk", "Goed", "Twijfel"]);
  });

  it("say so calmly when there are no comments yet", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("/comments") ? Response.json([]) : Response.json({}),
    );
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Opmerkingen" });
    expect(await within(section).findByText(/Nog geen opmerkingen/)).toBeDefined();
    expect(within(section).queryByRole("list")).toBeNull();
  });

  it("are not shown or asked for anonymous visitors", () => {
    const calls = serve();
    renderApp("/recept/linzencurry");

    expect(screen.queryByRole("region", { name: "Opmerkingen" })).toBeNull();
    expect(calls.filter((call) => call.url.includes("/comments"))).toHaveLength(0);
  });
});
