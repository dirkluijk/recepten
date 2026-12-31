import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PicnicStatus } from "../../shared/types.ts";
import { renderApp } from "../test/render.tsx";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

const unlinked: PicnicStatus = {
  enabled: true,
  state: "unlinked",
  email: null,
  linkedBy: null,
  linkedAt: null,
};

const linked: PicnicStatus = {
  enabled: true,
  state: "linked",
  email: "huis@example.test",
  linkedBy: "Dirk",
  linkedAt: "2026-12-31T19:05:00.000Z",
};

function serve(start: PicnicStatus, answers: Record<string, (body: unknown) => Response> = {}) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const method = init.method ?? "GET";
    calls.push({ method, url, body });
    const answer = answers[`${method} ${url}`];
    if (answer) return answer(body);
    if (url === "/api/menu/picnic") return Response.json(start);
    return Response.json([]);
  });
  return calls;
}

const section = () => screen.findByRole("region", { name: "Picnic" });

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("Picnic in Mijn › Boodschappen", () => {
  it("links the household's account with e-mail and password", async () => {
    const calls = serve(unlinked, { "POST /api/menu/picnic/login": () => Response.json(linked) });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });

    const picnic = await section();
    expect(within(picnic).getByText(/Nog niet gekoppeld/)).toBeDefined();
    await userEvent.type(
      within(picnic).getByLabelText("E-mailadres van Picnic"),
      "huis@example.test",
    );
    await userEvent.type(within(picnic).getByLabelText("Wachtwoord van Picnic"), "geheim");
    await userEvent.click(within(picnic).getByRole("button", { name: "Koppel Picnic" }));

    expect(calls.find((call) => call.url === "/api/menu/picnic/login")?.body).toEqual({
      email: "huis@example.test",
      password: "geheim",
    });
    expect(await within(picnic).findByText("huis@example.test")).toBeDefined();
    expect(within(picnic).getByText(/Gekoppeld door Dirk op 31 december/)).toBeDefined();
    expect(within(picnic).queryByLabelText("Wachtwoord van Picnic")).toBeNull();
  });

  it("asks for the SMS code when Picnic wants one", async () => {
    let state = unlinked;
    const calls = serve(unlinked, {
      "GET /api/menu/picnic": () => Response.json(state),
      "POST /api/menu/picnic/login": () => {
        state = { ...unlinked, state: "code" };
        return Response.json(state);
      },
      "POST /api/menu/picnic/code": (body) =>
        (body as { code: string }).code === "123456"
          ? Response.json(linked)
          : Response.json({ error: "Die code klopt niet." }, { status: 400 }),
    });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const picnic = await section();
    await userEvent.type(
      within(picnic).getByLabelText("E-mailadres van Picnic"),
      "huis@example.test",
    );
    await userEvent.type(within(picnic).getByLabelText("Wachtwoord van Picnic"), "geheim");
    await userEvent.click(within(picnic).getByRole("button", { name: "Koppel Picnic" }));

    const code = await within(picnic).findByLabelText("Code uit de sms");
    await userEvent.type(code, "000000");
    await userEvent.click(within(picnic).getByRole("button", { name: "Bevestig" }));
    expect((await within(picnic).findByRole("alert")).textContent).toBe("Die code klopt niet.");

    await userEvent.clear(code);
    await userEvent.type(code, "123456");
    await userEvent.click(within(picnic).getByRole("button", { name: "Bevestig" }));
    expect(await within(picnic).findByText("huis@example.test")).toBeDefined();
    expect(calls.filter((call) => call.url === "/api/menu/picnic/code")).toHaveLength(2);
  });

  it("shows the login again when the waiting code has run out", async () => {
    let state: PicnicStatus = { ...unlinked, state: "code" };
    serve(unlinked, {
      "GET /api/menu/picnic": () => Response.json(state),
      "POST /api/menu/picnic/code": () => {
        state = unlinked;
        return Response.json(
          { error: "De code is verlopen. Log opnieuw in bij Picnic." },
          { status: 409 },
        );
      },
    });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const picnic = await section();
    await userEvent.type(await within(picnic).findByLabelText("Code uit de sms"), "123456");
    await userEvent.click(within(picnic).getByRole("button", { name: "Bevestig" }));

    expect((await within(picnic).findByRole("alert")).textContent).toBe(
      "De code is verlopen. Log opnieuw in bij Picnic.",
    );
    expect(await within(picnic).findByLabelText("E-mailadres van Picnic")).toBeDefined();
  });

  it("shows Picnic's message when the login fails, and keeps the e-mail", async () => {
    serve(unlinked, {
      "POST /api/menu/picnic/login": () =>
        Response.json({ error: "Het e-mailadres of wachtwoord klopt niet." }, { status: 400 }),
    });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const picnic = await section();
    await userEvent.type(
      within(picnic).getByLabelText("E-mailadres van Picnic"),
      "huis@example.test",
    );
    await userEvent.type(within(picnic).getByLabelText("Wachtwoord van Picnic"), "fout");
    await userEvent.click(within(picnic).getByRole("button", { name: "Koppel Picnic" }));

    expect((await within(picnic).findByRole("alert")).textContent).toBe(
      "Het e-mailadres of wachtwoord klopt niet.",
    );
    expect(
      (within(picnic).getByLabelText("E-mailadres van Picnic") as HTMLInputElement).value,
    ).toBe("huis@example.test");
    expect((within(picnic).getByLabelText("Wachtwoord van Picnic") as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("unlinks after asking", async () => {
    const calls = serve(linked, { "DELETE /api/menu/picnic": () => Response.json(unlinked) });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const picnic = await section();
    await within(picnic).findByText("huis@example.test");
    const unlink = within(picnic).getByRole("button", { name: "Ontkoppel" });
    // A calm, outlined button: not the red primary one.
    expect(unlink.className).toBe("button small");

    await userEvent.click(unlink);
    const dialog = screen.getByRole("alertdialog", { name: "Picnic ontkoppelen?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Annuleer" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    await userEvent.click(unlink);
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Ontkoppel" }),
    );

    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: "/api/menu/picnic" });
    expect(await within(picnic).findByText(/Nog niet gekoppeld/)).toBeDefined();
  });

  it("checks a link on opening and asks to link again when it expired", async () => {
    serve(linked, {
      "POST /api/menu/picnic/check": () =>
        Response.json({ ...linked, state: "expired" } satisfies PicnicStatus),
    });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const picnic = await section();

    expect(await within(picnic).findByText(/De koppeling is verlopen/)).toBeDefined();
    await waitFor(() =>
      expect(within(picnic).getByLabelText("E-mailadres van Picnic")).toBeDefined(),
    );
  });

  it("tells when Picnic is off", async () => {
    serve({ ...unlinked, enabled: false });
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const picnic = await section();

    expect(within(picnic).getByText("Picnic staat nu uit.")).toBeDefined();
    expect(within(picnic).queryByRole("button")).toBeNull();
  });
});
