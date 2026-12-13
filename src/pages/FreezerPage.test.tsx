import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FreezerItem } from "../../shared/types.ts";
import { setAsideFor } from "../menu/lists.ts";
import { renderApp } from "../test/render.tsx";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function serve(items: FreezerItem[]) {
  const calls: Call[] = [];
  let next = 100;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method ?? "GET", url, body });
    if (url === "/api/menu/freezer" && init.method === "POST") {
      const added = (body as { items: Omit<FreezerItem, "id">[] }).items.map((item) => ({
        id: next++,
        ...item,
      }));
      items.push(...added);
      return Response.json(added, { status: 201 });
    }
    if (url === "/api/menu/freezer") return Response.json(items);
    const id = Number(url.split("/").pop());
    const index = items.findIndex((item) => item.id === id);
    if (init.method === "PUT") items[index] = { id, ...(body as Omit<FreezerItem, "id">) };
    if (init.method === "DELETE") items.splice(index, 1);
    return Response.json({ id });
  });
  return calls;
}

const items = (): FreezerItem[] => [
  { id: 1, name: "Boontjes", count: 2, unit: "zakken", forWhom: null, planned: null },
  { id: 2, name: "Pizzadeeg", count: null, unit: null, forWhom: null, planned: null },
  { id: 3, name: "Pastasaus", count: 1, unit: "bakje", forWhom: setAsideFor, planned: null },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("FreezerPage", () => {
  it("groups the items and shows a stepper only with a count", async () => {
    serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    const freezer = await screen.findByRole("region", { name: "Vriezer" });
    const rows = within(freezer).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["Boontjes2 zakken", "Pizzadeeg"]);
    expect(within(rows[1] as HTMLElement).queryByRole("button", { name: /Minder/ })).toBeNull();
    const setAside = screen.getByRole("region", { name: `Voor ${setAsideFor}` });
    expect(within(setAside).getByText("Pastasaus")).toBeDefined();
    expect(within(setAside).getByRole("heading").textContent).toBe(`Voor ${setAsideFor} 💛`);
    expect(within(setAside).getAllByRole("listitem")[0]?.textContent).toBe("💛Pastasaus1 bakje");
  });

  it("counts up and down with the stepper", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Meer Boontjes" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")).toEqual({
        method: "PUT",
        url: "/api/menu/freezer/1",
        body: { name: "Boontjes", count: 3, unit: "zakken", forWhom: null },
      }),
    );
    expect(screen.getByText("3 zakken")).toBeDefined();
  });

  it("removes an item after the last one is used, unless undone", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    await user.click(await screen.findByRole("button", { name: "Minder Pastasaus" }));
    expect(screen.getByRole("status").textContent).toContain("Pastasaus is op");
    expect(screen.queryByText("Pastasaus")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ongedaan maken" }));
    expect(screen.getByText("Pastasaus")).toBeDefined();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Minder Pastasaus" }));
    await user.click(screen.getByRole("button", { name: "Meer Boontjes" }));
    await waitFor(() => expect(calls.filter((call) => call.method === "GET")).toHaveLength(2));
    expect(screen.queryByText("Pastasaus")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(calls.filter((call) => call.method === "DELETE").map((call) => call.url)).toEqual([
      "/api/menu/freezer/3",
    ]);
  });

  it("adds with a parsed count, in the group it was typed in", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.type(
      await screen.findByRole("textbox", { name: `Nieuw voor ${setAsideFor}` }),
      "pompoenpuree 4 blokjes{Enter}",
    );

    await waitFor(() =>
      expect(calls.find((call) => call.method === "POST")?.body).toEqual({
        items: [{ name: "Pompoenpuree", count: 4, unit: "blokjes", forWhom: setAsideFor }],
      }),
    );
    const setAside = screen.getByRole("region", { name: `Voor ${setAsideFor}` });
    expect(await within(setAside).findByText("Pompoenpuree")).toBeDefined();
  });

  it("moves an item to the other group in its sheet", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Pas Pizzadeeg aan" }));
    const sheet = screen.getByRole("dialog", { name: "Pizzadeeg" });
    await userEvent.type(within(sheet).getByRole("spinbutton", { name: "Aantal" }), "2");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Eenheid" }), "bollen");
    await userEvent.click(within(sheet).getByRole("switch", { name: `Voor ${setAsideFor}` }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
        name: "Pizzadeeg",
        count: 2,
        unit: "bollen",
        forWhom: setAsideFor,
      }),
    );
  });
});
