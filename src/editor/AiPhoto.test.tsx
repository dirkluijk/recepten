import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../../shared/types.ts";
import { BookReloadContext } from "../data/book.tsx";
import { recipes, renderApp } from "../test/render.tsx";
import { AiPhoto, budgetText } from "./AiPhoto.tsx";

const recipe = recipes[2] as Recipe;
const usage = (images4b: number, images9b: number) => ({
  remaining: images4b * 105,
  images: { "4b": images4b, "9b": images9b },
});

function stubApi(handlers: Record<string, (body: unknown) => Response>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${url}`;
    calls.push(key);
    const handler = Object.entries(handlers).find(([pattern]) => key.startsWith(pattern))?.[1];
    return handler
      ? handler(init.body ? JSON.parse(String(init.body)) : null)
      : new Response(null, { status: 204 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("AiPhoto", () => {
  it("shows a candidate, tries again with 9B and stores the approved one", async () => {
    let made = 0;
    const calls = stubApi({
      "GET /api/edit/ai/usage": () => Response.json(usage(90, 7)),
      "POST /api/edit/recipes/linzencurry/photo/generate": () =>
        Response.json({ candidate: `linzencurry-0000000${++made}`, usage: usage(80, 6) }),
      "POST /api/edit/recipes/linzencurry/photo/approve": () =>
        Response.json({ photoKey: "x.jpg" }),
    });
    const reload = vi.fn(async () => {});
    render(
      <BookReloadContext value={reload}>
        <AiPhoto recipe={recipe} online />
      </BookReloadContext>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Maak AI-beeld" }));
    const image = await screen.findByRole("img", { name: "AI-voorstel voor Linzencurry" });
    expect(
      screen.getByText("Vandaag nog ongeveer 80 AI-beelden (of 6 met het sterkere model)."),
    ).toBeDefined();
    expect(image.getAttribute("src")).toBe("/api/edit/ai/candidates/linzencurry-00000001");

    const stronger = screen.getByRole("button", { name: "Opnieuw (sterker model)" });
    expect(stronger.getAttribute("title")).toBe(
      "Volgt het recept beter, maar je kunt er maar een paar per dag maken.",
    );
    expect(
      screen.getByText("Volgt het recept beter, maar je kunt er maar een paar per dag maken."),
    ).toBeDefined();
    await userEvent.click(stronger);
    await waitFor(() =>
      expect(screen.getByRole("img").getAttribute("src")).toBe(
        "/api/edit/ai/candidates/linzencurry-00000002",
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Gebruik deze" }));

    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(calls).toContain("DELETE /api/edit/ai/candidates/linzencurry-00000001");
    expect(calls.filter((call) => call.startsWith("POST"))).toEqual([
      "POST /api/edit/recipes/linzencurry/photo/generate",
      "POST /api/edit/recipes/linzencurry/photo/generate",
      "POST /api/edit/recipes/linzencurry/photo/approve",
    ]);
  });

  it("sends the hint with every try", async () => {
    const bodies: unknown[] = [];
    stubApi({
      "POST /api/edit/recipes/linzencurry/photo/generate": (body) => {
        bodies.push(body);
        return Response.json({ candidate: "linzencurry-0000000a", usage: usage(80, 6) });
      },
    });
    render(<AiPhoto recipe={recipe} online />);

    await userEvent.click(screen.getByRole("button", { name: "Maak AI-beeld" }));
    await screen.findByRole("img");
    await userEvent.type(
      screen.getByLabelText("Aanwijzing (optioneel)"),
      "  meer saus, van bovenaf ",
    );
    await userEvent.click(screen.getByRole("button", { name: "Opnieuw" }));
    await userEvent.click(screen.getByRole("button", { name: "Opnieuw (sterker model)" }));

    await waitFor(() => expect(bodies).toHaveLength(3));
    expect(bodies).toEqual([
      { model: "4b" },
      { model: "4b", hint: "meer saus, van bovenaf" },
      { model: "9b", hint: "meer saus, van bovenaf" },
    ]);
    expect(screen.getByLabelText("Aanwijzing (optioneel)").getAttribute("maxlength")).toBe("200");
  });

  it("explains an empty daily budget", async () => {
    stubApi({
      "GET /api/edit/ai/usage": () => Response.json(usage(3, 0)),
      POST: () =>
        Response.json({ error: "Het gratis dagbudget voor AI-beelden is op." }, { status: 429 }),
    });
    render(<AiPhoto recipe={recipe} online />);

    await userEvent.click(screen.getByRole("button", { name: "Maak AI-beeld" }));

    expect((await screen.findByRole("alert")).textContent).toContain("dagbudget");
  });

  it("says when nothing is left", () => {
    expect(budgetText(usage(0, 0))).toBe("Het dagbudget voor AI-beelden is op.");
  });
});

describe("recipes without a photo", () => {
  it("go one by one in Mijn, Foto's, with a skip", async () => {
    stubApi({ "GET /api/edit/ai/usage": () => Response.json(usage(90, 7)) });
    renderApp("/beheer/fotos", undefined, { editor: "editor" });

    expect(screen.getByText("Nog 8 recepten zonder foto.")).toBeDefined();
    expect(
      screen.getByRole("heading", { level: 3, name: "Tomatenpasta met basilicum" }),
    ).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Sla over" }));
    expect(screen.getByRole("heading", { level: 3, name: "Kip uit de oven" })).toBeDefined();
  });
});
