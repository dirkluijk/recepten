import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";
import { isBareStart, readStartPage, saveStartPage, startPageKey } from "./startPage.ts";

beforeEach(() => localStorage.removeItem(startPageKey));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

const at = (pathname: string, search = "", hash = "") => ({ pathname, search, hash });

describe("start page", () => {
  it("defaults to the week menu and remembers the book", () => {
    expect(readStartPage()).toBe("menu");
    saveStartPage("book");
    expect(localStorage.getItem(startPageKey)).toBe("book");
    expect(readStartPage()).toBe("book");
  });

  it("only treats a bare / as a start", () => {
    expect(isBareStart(at("/"))).toBe(true);
    expect(isBareStart(at("/", "?q=kip"))).toBe(false);
    expect(isBareStart(at("/", "", "#soepen"))).toBe(false);
    expect(isBareStart(at("/recept/linzencurry"))).toBe(false);
  });

  it("opens editors on the week menu, and visitors and shared links as they are", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const editor = renderApp("/", undefined, { editor: "editor" });
    expect(await screen.findByRole("heading", { level: 1, name: "Weekmenu" })).toBeDefined();
    editor.unmount();

    const visitor = renderApp("/", undefined, { editor: "anonymous" });
    expect(screen.queryByRole("heading", { level: 1, name: "Weekmenu" })).toBeNull();
    visitor.unmount();

    renderApp("/recept/linzencurry", undefined, { editor: "editor" });
    expect(await screen.findByRole("heading", { level: 1, name: "Linzencurry" })).toBeDefined();
  });

  it("stays on the book when the editor chose it, and Recepten later stays on the book", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    saveStartPage("book");
    const book = renderApp("/", undefined, { editor: "editor" });
    expect(screen.queryByRole("heading", { level: 1, name: "Weekmenu" })).toBeNull();
    book.unmount();

    localStorage.clear();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await userEvent.click(screen.getByRole("link", { name: "Recepten" }));
    expect(screen.queryByRole("heading", { level: 1, name: "Weekmenu" })).toBeNull();
  });
});
