import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.tsx";
import { EditorContext } from "../auth/editor.tsx";
import { BookContext, BookReloadContext } from "../data/book.tsx";
import { isUpdateHeld } from "../offline/hold.ts";
import { chapters, labels, recipes, renderApp, units } from "../test/render.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ManagePage", () => {
  it("is a short menu with sections that lead to their own pages", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    renderApp("/beheer", undefined, { editor: "editor", firstName: "Mira" });

    expect(screen.getByRole("heading", { level: 1, name: "Mira" })).toBeDefined();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Account", "Meldingen", "Weergave", "Receptenboek", "Over de app"]);
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    for (const href of [
      "/account",
      "/beheer/meldingen",
      "/beheer/hoofdstukken",
      "/beheer/labels",
      "/beheer/eenheden",
      "/beheer/dagthemas",
      "/beheer/fotos",
      "/boek",
      "/wat-is-er-nieuw",
    ]) {
      expect(links).toContain(href);
    }
    expect(screen.queryByLabelText("Nieuw hoofdstuk")).toBeNull();
    expect(screen.getByText(/^Versie /)).toBeDefined();
  });

  it("opens a section with a way back to Mijn and keeps the Mijn tab active", async () => {
    renderApp("/beheer", undefined, { editor: "editor" });

    await userEvent.click(screen.getByRole("link", { name: /^Hoofdstukken/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Hoofdstukken" })).toBeDefined();
    expect(screen.getByLabelText("Nieuw hoofdstuk")).toBeDefined();
    expect(screen.getByRole("button", { name: "Mijn" }).getAttribute("aria-current")).toBe("page");

    await userEvent.click(screen.getByRole("link", { name: "Terug naar Mijn" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Receptenboek" })).toBeDefined();
  });

  it("starts the next page without the save message of the previous one", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    render(
      <MemoryRouter initialEntries={["/beheer/labels"]}>
        <BookContext value={{ status: "ready", chapters, labels, units, recipes }}>
          <BookReloadContext value={async () => {}}>
            <EditorContext value={{ status: "editor", requestEdit: () => {}, firstName: null }}>
              <Link to="/beheer/eenheden">Naar eenheden</Link>
              <App />
            </EditorContext>
          </BookReloadContext>
        </BookContext>
      </MemoryRouter>,
    );

    const name = screen.getByLabelText("Naam van Mager");
    await userEvent.type(name, "!");
    await userEvent.click(
      within(name.closest("li") as HTMLElement).getByRole("button", { name: "Bewaar" }),
    );
    expect((await screen.findByRole("status")).textContent).toBe("Label bewaard.");

    await userEvent.click(screen.getByRole("link", { name: "Naar eenheden" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Eenheden" })).toBeDefined();
    expect(screen.queryByText("Label bewaard.")).toBeNull();
  });

  it("keeps the freezer reminder under Meldingen", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    renderApp("/beheer/meldingen", undefined, { editor: "editor" });

    expect(screen.getByRole("heading", { level: 1, name: "Meldingen" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "Vriezerherinnering" })).toBeDefined();
  });

  it("shows an unknown section as not found", () => {
    renderApp("/beheer/bestaat-niet", undefined, { editor: "editor" });

    expect(screen.queryByRole("heading", { level: 1, name: "Mijn" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toBe("");
  });

  it("holds the update prompt only while a row or new item has unsaved input", async () => {
    renderApp("/beheer/hoofdstukken", undefined, { editor: "editor" });
    expect(isUpdateHeld()).toBe(false);

    const name = screen.getByLabelText("Naam van Desserts");
    await userEvent.type(name, "!");
    expect(isUpdateHeld()).toBe(true);
    await userEvent.type(name, "{Backspace}");
    expect(isUpdateHeld()).toBe(false);

    await userEvent.type(screen.getByLabelText("Nieuw hoofdstuk"), "Bijgerechten");
    expect(isUpdateHeld()).toBe(true);
    await userEvent.clear(screen.getByLabelText("Nieuw hoofdstuk"));
    expect(isUpdateHeld()).toBe(false);
  });

  it("switches between light, dark and the system theme", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    renderApp("/beheer", undefined, { editor: "editor" });

    const dark = await screen.findByRole("button", { name: "Donker" });
    expect(screen.getByRole("button", { name: "Systeem" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    await userEvent.click(dark);
    expect(dark.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("recepten.theme")).toBe("dark");

    await userEvent.click(screen.getByRole("button", { name: "Systeem" }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem("recepten.theme")).toBeNull();
  });

  it("adds a chapter and renames a label", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if ((init.method ?? "GET") !== "GET")
        calls.push({
          method: init.method ?? "GET",
          url,
          body: JSON.parse(String(init.body ?? "null")),
        });
      return new Response(JSON.stringify({ slug: "x" }), { status: 200 });
    });
    renderApp("/beheer/hoofdstukken", undefined, { editor: "editor" });

    await userEvent.type(screen.getByLabelText("Nieuw hoofdstuk"), "Bijgerechten");
    await userEvent.click(screen.getByRole("button", { name: "Hoofdstuk" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: "POST",
      url: "/api/edit/chapters",
      body: { name: "Bijgerechten", color: "indigo", mode: "bereiden", moment: "maaltijd" },
    });
    expect((await screen.findByRole("status")).textContent).toBe("Hoofdstuk toegevoegd.");

    await userEvent.click(screen.getByRole("link", { name: "Terug naar Mijn" }));
    await userEvent.click(await screen.findByRole("link", { name: /^Labels/ }));
    const name = await screen.findByLabelText("Naam van Mager");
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

  it("sets the moment of a chapter, for the dice in Inspiratie", async () => {
    const calls: { method: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit = {}) => {
      calls.push({ method: init.method ?? "GET", body: JSON.parse(String(init.body ?? "null")) });
      return new Response(JSON.stringify({ slug: "x" }), { status: 200 });
    });
    renderApp("/beheer/hoofdstukken", undefined, { editor: "editor" });

    const moment = screen.getByLabelText("Moment van Sauzen");
    expect((moment as HTMLSelectElement).value).toBe("erbij");
    await userEvent.selectOptions(moment, "maaltijd");
    await userEvent.click(
      (moment.closest("li") as HTMLElement).querySelector("button.button") as HTMLElement,
    );

    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ moment: "maaltijd" });
  });

  it("sets the mode of a chapter", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      calls.push({
        method: init.method ?? "GET",
        url,
        body: JSON.parse(String(init.body ?? "null")),
      });
      return new Response(JSON.stringify({ slug: "x" }), { status: 200 });
    });
    renderApp("/beheer/hoofdstukken", undefined, { editor: "editor" });

    const mode = screen.getByLabelText("Modus van Desserts");
    expect((mode as HTMLSelectElement).value).toBe("bereiden");
    await userEvent.selectOptions(mode, "bakken");
    const row = mode.closest("li") as HTMLElement;
    await userEvent.click(row.querySelector("button.button") as HTMLElement);

    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PUT")).toEqual({
      method: "PUT",
      url: "/api/edit/chapters/desserts",
      body: { name: "Desserts", color: "plum", mode: "bakken", moment: "toetje" },
    });
  });

  it("keeps chapters with recipes from being removed", () => {
    renderApp("/beheer/hoofdstukken", undefined, { editor: "editor" });

    const desserts = screen.getByLabelText("Naam van Desserts").closest("li") as HTMLElement;
    const remove = [...desserts.querySelectorAll("button")].find(
      (b) => b.textContent === "Verwijder",
    );
    expect(remove?.disabled).toBe(true);
  });

  describe("units", () => {
    function record() {
      const calls: { method: string; url: string; body: unknown }[] = [];
      vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
        if ((init.method ?? "GET") !== "GET")
          calls.push({
            method: init.method ?? "GET",
            url,
            body: JSON.parse(String(init.body ?? "null")),
          });
        return new Response(JSON.stringify({ id: 99 }), { status: 200 });
      });
      return calls;
    }

    it("adds a unit with its plural and kind", async () => {
      const calls = record();
      renderApp("/beheer/eenheden", undefined, { editor: "editor" });

      await userEvent.type(screen.getByLabelText("Nieuwe eenheid"), "kopje");
      await userEvent.type(screen.getByLabelText("Meervoud van de nieuwe eenheid"), "kopjes");
      await userEvent.selectOptions(screen.getByLabelText("Soort van de nieuwe eenheid"), "volume");
      await userEvent.click(screen.getByRole("button", { name: "Eenheid" }));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]).toEqual({
        method: "POST",
        url: "/api/edit/units",
        body: { name: "kopje", plural: "kopjes", kind: "volume" },
      });
    });

    it("renames a unit", async () => {
      const calls = record();
      renderApp("/beheer/eenheden", undefined, { editor: "editor" });

      const name = screen.getByLabelText("Naam van teen");
      await userEvent.clear(name);
      await userEvent.type(name, "teentje");
      const plural = screen.getByLabelText("Meervoud van teen");
      await userEvent.clear(plural);
      await userEvent.type(plural, "teentjes");
      const row = name.closest("li") as HTMLElement;
      await userEvent.click(within(row).getByRole("button", { name: "Bewaar" }));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]).toEqual({
        method: "PUT",
        url: "/api/edit/units/7",
        body: { name: "teentje", plural: "teentjes", kind: "stuk" },
      });
    });

    it("moves a unit up in the order", async () => {
      const calls = record();
      renderApp("/beheer/eenheden", undefined, { editor: "editor" });

      await userEvent.click(screen.getByRole("button", { name: "el omhoog" }));

      await waitFor(() => expect(calls).toHaveLength(1));
      const ids = (calls[0]?.body as { ids: number[] } | undefined)?.ids ?? [];
      expect(calls[0]?.url).toBe("/api/edit/units/order");
      expect(ids.slice(0, 3)).toEqual([2, 1, 3]);
      expect(ids).toHaveLength(26);
    });

    it("only removes units that no recipe uses", () => {
      renderApp("/beheer/eenheden", undefined, { editor: "editor" });

      const remove = (unit: string) =>
        within(screen.getByLabelText(`Naam van ${unit}`).closest("li") as HTMLElement).getByRole(
          "button",
          { name: "Verwijder" },
        ) as HTMLButtonElement;
      expect(remove("teen").disabled).toBe(true);
      expect(remove("hand").disabled).toBe(false);
    });
  });

  describe("day themes", () => {
    it("sets a theme per weekday", async () => {
      const calls: { method: string; url: string; body: unknown }[] = [];
      vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
        if ((init.method ?? "GET") !== "GET")
          calls.push({
            method: init.method ?? "GET",
            url,
            body: JSON.parse(String(init.body ?? "null")),
          });
        if (url === "/api/menu/themes") {
          return Response.json([
            null,
            { emoji: "🧩", name: "Vergeten of makkelijk" },
            null,
            null,
            null,
            null,
            null,
          ]);
        }
        return Response.json({ ok: true });
      });
      renderApp("/beheer/dagthemas", undefined, { editor: "editor" });

      const tuesday = await screen.findByLabelText("Thema voor dinsdag");
      expect((tuesday as HTMLInputElement).value).toBe("Vergeten of makkelijk");
      await userEvent.type(screen.getByLabelText("Emoji voor vrijdag"), "🍕");
      await userEvent.type(screen.getByLabelText("Thema voor vrijdag"), "Pizzadag");
      const row = screen.getByLabelText("Thema voor vrijdag").closest("li") as HTMLElement;
      await userEvent.click(within(row).getByRole("button", { name: "Bewaar" }));

      await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
      expect(calls.find((call) => call.method === "PUT")).toEqual({
        method: "PUT",
        url: "/api/menu/themes/5",
        body: { emoji: "🍕", name: "Pizzadag" },
      });
    });
  });
});
