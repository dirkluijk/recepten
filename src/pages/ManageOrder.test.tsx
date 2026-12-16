import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recipes, renderApp } from "../test/render.tsx";
import { moveItem } from "./ManageOrder.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

function serve() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(null, { status: 204 });
  });
  return calls;
}

const id = (slug: string) => recipes.find((recipe) => recipe.slug === slug)?.id;
const titles = () =>
  within(screen.getByRole("list", { name: "Recepten in Hoofdgerechten" }))
    .getAllByRole("listitem")
    .map((item) => item.querySelector(".order-title")?.textContent);

describe("moveItem", () => {
  it("moves one item to another place", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 1, 5)).toEqual(["a", "b", "c"]);
  });
});

describe("Volgorde in Mijn", () => {
  it("moves a recipe with the buttons and saves the chapter's order", async () => {
    const calls = serve();
    renderApp("/beheer/volgorde?hoofdstuk=hoofdgerechten", undefined, { editor: "editor" });

    expect(titles()).toEqual(["Tomatenpasta met basilicum", "Kip uit de oven", "Linzencurry"]);
    expect(
      screen.getByRole("button", { name: "Tomatenpasta met basilicum omhoog" }),
    ).toHaveProperty("disabled", true);
    await userEvent.click(screen.getByRole("button", { name: "Linzencurry omhoog" }));
    await userEvent.click(screen.getByRole("button", { name: "Linzencurry omhoog" }));

    expect(titles()).toEqual(["Linzencurry", "Tomatenpasta met basilicum", "Kip uit de oven"]);
    expect(screen.getByRole("status").textContent).toBe("Linzencurry staat nu op plek 1 van 3.");

    await userEvent.click(screen.getByRole("button", { name: "Bewaar volgorde" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    expect(calls.find((call) => call.method === "PUT")).toEqual({
      method: "PUT",
      url: "/api/edit/chapters/hoofdgerechten/order",
      body: {
        recipes: [id("linzencurry"), id("tomatenpasta-met-basilicum"), id("kip-uit-de-oven")],
      },
    });
  });

  it("drags a recipe by its handle", () => {
    serve();
    renderApp("/beheer/volgorde?hoofdstuk=hoofdgerechten", undefined, { editor: "editor" });
    const items = within(
      screen.getByRole("list", { name: "Recepten in Hoofdgerechten" }),
    ).getAllByRole("listitem");
    items.forEach((item, index) => {
      item.getBoundingClientRect = () =>
        DOMRect.fromRect({ x: 0, y: index * 50, width: 300, height: 50 });
    });
    const handle = document.querySelector('[aria-label="Sleep Kip uit de oven"]') as HTMLElement;

    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 75 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 140 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 140 });

    expect(titles()).toEqual(["Tomatenpasta met basilicum", "Linzencurry", "Kip uit de oven"]);
  });

  it("keeps a recipe in place while it is dragged within its own row", () => {
    serve();
    renderApp("/beheer/volgorde?hoofdstuk=hoofdgerechten", undefined, { editor: "editor" });
    const items = within(
      screen.getByRole("list", { name: "Recepten in Hoofdgerechten" }),
    ).getAllByRole("listitem");
    items.forEach((item, index) => {
      item.getBoundingClientRect = () =>
        DOMRect.fromRect({ x: 0, y: index * 50, width: 300, height: 50 });
    });
    const handle = document.querySelector('[aria-label="Sleep Kip uit de oven"]') as HTMLElement;

    // Down into the bottom half of its own row, then just past the middle of the next one.
    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 60 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 90 });
    expect(titles()).toEqual(["Tomatenpasta met basilicum", "Kip uit de oven", "Linzencurry"]);
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 130 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 130 });
    expect(titles()).toEqual(["Tomatenpasta met basilicum", "Linzencurry", "Kip uit de oven"]);
  });

  it("shows another chapter and leaves it unsaved until asked", async () => {
    const calls = serve();
    renderApp("/beheer/volgorde?hoofdstuk=dranken", undefined, { editor: "editor" });

    expect(screen.getByRole("list", { name: "Recepten in Dranken" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Bewaar volgorde" })).toBeNull();
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(0);
  });
});
