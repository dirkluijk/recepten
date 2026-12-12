import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../../shared/types.ts";
import { Photo } from "../components/Photo.tsx";
import { BookReloadContext } from "../data/book.tsx";
import { recipes } from "../test/render.tsx";
import { PhotoEditor } from "./PhotoEditor.tsx";

vi.mock("./resize.ts", () => ({
  resizeImage: async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
}));

afterEach(() => vi.unstubAllGlobals());

const recipe = recipes[0] as Recipe;
const usage = { remaining: 9000, images: { "4b": 85, "9b": 6 } };

function renderEditor(withPhoto: boolean, reload = vi.fn(async () => {})) {
  render(
    <BookReloadContext value={reload}>
      <PhotoEditor
        recipe={withPhoto ? { ...recipe, photoKey: "pasta-1.jpg", photoSource: "upload" } : recipe}
        online
      />
    </BookReloadContext>,
  );
  return reload;
}

describe("PhotoEditor", () => {
  it("uploads a resized photo and reloads the book", async () => {
    const calls: { url: string; method: string; type: string | null }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if ((init.method ?? "GET") === "GET") return Response.json(usage);
      calls.push({
        url,
        method: init.method ?? "GET",
        type: new Headers(init.headers).get("content-type"),
      });
      return Response.json({ photoKey: "x.jpg" });
    });
    const reload = renderEditor(false);
    expect(screen.getByText("Nog geen foto")).toBeDefined();

    await userEvent.upload(
      screen.getByLabelText("Kies uit album"),
      new File(["x"], "pasta.heic", { type: "image/heic" }),
    );

    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(calls).toEqual([
      { url: `/api/edit/recipes/${recipe.slug}/photo`, method: "PUT", type: "image/jpeg" },
    ]);
  });

  it("removes a photo", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if ((init.method ?? "GET") === "GET") return Response.json(usage);
      calls.push(`${init.method} ${url}`);
      return new Response(null, { status: 204 });
    });
    renderEditor(true);

    await userEvent.click(screen.getByRole("button", { name: "Verwijder foto" }));

    await waitFor(() => expect(calls).toEqual([`DELETE /api/edit/recipes/${recipe.slug}/photo`]));
  });

  it("shows the server's message when an upload fails", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: "De foto is te groot of leeg (maximaal 4 MB)." }, { status: 400 }),
    );
    renderEditor(false);

    await userEvent.upload(
      screen.getByLabelText("Maak foto"),
      new File(["x"], "a.jpg", { type: "image/jpeg" }),
    );

    expect((await screen.findByRole("alert")).textContent).toContain("te groot");
  });

  it("waits for a saved recipe", () => {
    render(<PhotoEditor recipe={null} online />);

    expect(screen.getByText(/nadat je het recept hebt bewaard/)).toBeDefined();
  });
});

describe("Photo", () => {
  it("labels AI images", () => {
    render(
      <Photo photoKey="a.jpg" source="@cf/black-forest-labs/flux-2-klein-4b" alt="Foto van soep" />,
    );

    expect(screen.getByRole("img", { name: "Foto van soep" }).getAttribute("src")).toBe(
      "/api/photos/a.jpg",
    );
    expect(screen.getByText("AI-beeld")).toBeDefined();
  });

  it("does not label uploads", () => {
    render(<Photo photoKey="a.jpg" source="upload" alt="Foto van soep" />);

    expect(screen.queryByText("AI-beeld")).toBeNull();
  });
});
