import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HistorySuggestion, PicnicStatus } from "../../shared/types.ts";
import { renderApp } from "../test/render.tsx";

const linked: PicnicStatus = {
  enabled: true,
  state: "linked",
  email: "huis@example.test",
  linkedBy: "Dirk",
  linkedAt: "2026-12-31T19:05:00.000Z",
};

const suggestion = (
  name: string,
  confidence: HistorySuggestion["confidence"],
  product: string,
  alternatives: HistorySuggestion["alternatives"] = [],
): HistorySuggestion => ({
  key: name,
  name,
  product: { id: `s-${name}`, name: product, brand: null, quantity: "1 stuk" },
  timesBought: 3,
  confidence,
  alternatives,
});

const suggestions: HistorySuggestion[] = [
  suggestion("eieren", "sure", "Picnic boerderij-eitjes"),
  suggestion("kokosmelk", "ai", "Picnic kokosmelk"),
  suggestion("tomatenblokjes", "doubt", "Picnic bio tomatenblokjes", [
    { id: "s-tomatenblokjes", name: "Picnic bio tomatenblokjes", quantity: "400 gram" },
    { id: "s-kruiden", name: "Picnic tomatenblokjes met kruiden", quantity: "400 gram" },
  ]),
];

interface Call {
  method: string;
  url: string;
  body: { items?: unknown[] } | undefined;
}

function serve(
  answer: () => Response = () => Response.json({ deliveries: 8, suggestions }),
  status: PicnicStatus = linked,
) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/menu/picnic") return Response.json(status);
    if (url === "/api/menu/picnic/history/suggestions") return answer();
    if (url === "/api/menu/picnic/history/confirm") {
      const items = (body?.items ?? []) as { name: string }[];
      return Response.json({ saved: items.map((item) => item.name), skipped: [] });
    }
    return Response.json([]);
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function open() {
  renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
  await userEvent.click(await screen.findByRole("button", { name: "Slim koppelen" }));
  return screen.findByRole("region", { name: "3 voorstellen" });
}

describe("Slim koppelen", () => {
  it("is not offered when Picnic is not linked", async () => {
    serve(undefined, { ...linked, state: "unlinked", email: null });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    await screen.findByRole("region", { name: "Picnic" });
    expect(screen.queryByRole("button", { name: "Slim koppelen" })).toBeNull();
  });

  it("proposes a product per ingredient, sure ones on and doubtful ones off", async () => {
    serve();
    const list = await open();

    const eggs = within(list).getByRole("listitem", { name: "eieren" });
    expect(within(eggs).getByText("Zeker")).toBeDefined();
    expect((within(eggs).getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
    const tomatoes = within(list).getByRole("listitem", { name: "tomatenblokjes" });
    expect(within(tomatoes).getByText("Twijfel")).toBeDefined();
    expect((within(tomatoes).getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    expect(within(list).getByRole("button", { name: "Leg 2 vast" })).toBeDefined();
  });

  it("picks one of the doubtful products and saves the ones ticked", async () => {
    const calls = serve();
    const list = await open();
    const tomatoes = within(list).getByRole("listitem", { name: "tomatenblokjes" });

    await userEvent.click(within(tomatoes).getByRole("radio", { name: /met kruiden/ }));
    await userEvent.click(within(list).getByRole("checkbox", { name: "Neem kokosmelk mee" }));
    await userEvent.click(within(list).getByRole("button", { name: "Leg 2 vast" }));

    expect(calls.at(-1)?.body).toEqual({
      items: [
        {
          name: "eieren",
          product: {
            id: "s-eieren",
            name: "Picnic boerderij-eitjes",
            brand: null,
            quantity: "1 stuk",
          },
        },
        {
          name: "tomatenblokjes",
          product: {
            id: "s-kruiden",
            name: "Picnic tomatenblokjes met kruiden",
            brand: null,
            quantity: "400 gram",
          },
        },
      ],
    });
    expect(await screen.findByText("2 producten onthouden.")).toBeDefined();
  });

  it("says when everything is linked already, or no deliveries were found", async () => {
    serve(() => Response.json({ deliveries: 8, suggestions: [] }));
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: "Slim koppelen" }));
    expect(await screen.findByText("Alles is al gekoppeld.")).toBeDefined();

    serve(() => Response.json({ deliveries: 0, suggestions: [] }));
    await userEvent.click(screen.getByRole("button", { name: "Slim koppelen" }));
    expect(await screen.findByText("Geen bestellingen gevonden.")).toBeDefined();
  });

  it("says plainly when Picnic does not work", async () => {
    serve(() => Response.json({ error: "Picnic doet het nu niet." }, { status: 502 }));
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: "Slim koppelen" }));
    expect(await screen.findByText("Picnic doet het nu niet.")).toBeDefined();
  });
});
