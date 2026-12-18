import { describe, expect, it } from "vitest";
import { checkPageUrl, fetchPage, maxPageBytes } from "./page-fetch.ts";

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

const html = (body: string, init: ResponseInit = {}) =>
  new Response(body, {
    ...init,
    headers: { "content-type": "text/html; charset=utf-8", ...init.headers },
  });

/** Answers by URL and remembers what was asked. */
function site(pages: Record<string, () => Response>) {
  const asked: { url: string; init: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    asked.push({ url, init });
    const page = pages[url];
    if (!page) throw new Error(`unexpected fetch ${url}`);
    return page();
  };
  return { fetcher, asked };
}

const message = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return "no error";
};

describe("which links may be fetched", () => {
  it.each([
    "https://recepten.example.test/pasta",
    "https://www.example.test/a/b?c=d#stap",
    "HTTPS://Example.test/",
  ])("allows %s", (url) => {
    expect(() => checkPageUrl(url)).not.toThrow();
  });

  it.each([
    ["http://example.test/", "Alleen links die met https:// beginnen"],
    ["ftp://example.test/", "Alleen links die met https:// beginnen"],
    ["https://user:secret@example.test/", "zonder inlognaam"],
    ["https://example.test:8443/", "poort"],
    ["https://127.0.0.1/", "openbare website"],
    ["https://10.0.0.8/", "openbare website"],
    ["https://[::1]/", "openbare website"],
    ["https://localhost/", "openbare website"],
    ["https://printer.local/", "openbare website"],
    ["https://intranet/", "openbare website"],
    ["https://metadata.internal/", "openbare website"],
    ["geen link", "Dit is geen link"],
  ])("refuses %s", (url, text) => {
    expect(() => checkPageUrl(url)).toThrow(text);
  });
});

describe("fetching a page", () => {
  it("gets the html with a plain GET, without cookies or credentials", async () => {
    const { fetcher, asked } = site({ "https://example.test/pasta": () => html("<p>ok</p>") });
    const page = await fetchPage("https://example.test/pasta", { fetcher });

    expect(page).toEqual({ url: "https://example.test/pasta", html: "<p>ok</p>" });
    const init = asked[0]?.init ?? {};
    expect(init.method).toBe("GET");
    expect(init.redirect).toBe("manual");
    const headers = new Headers(init.headers);
    expect(headers.get("cookie")).toBeNull();
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("accept")).toContain("text/html");
  });

  it("follows redirects by hand and checks every hop", async () => {
    const { fetcher, asked } = site({
      "https://example.test/old": () =>
        new Response(null, { status: 301, headers: { location: "/new" } }),
      "https://example.test/new": () =>
        new Response(null, { status: 302, headers: { location: "https://www.example.test/r" } }),
      "https://www.example.test/r": () => html("<p>hier</p>"),
    });
    const page = await fetchPage("https://example.test/old", { fetcher });
    expect(page.url).toBe("https://www.example.test/r");
    expect(asked.map((entry) => entry.url)).toHaveLength(3);
  });

  it("refuses a redirect to a private address or plain http", async () => {
    for (const location of [
      "https://127.0.0.1/admin",
      "http://example.test/",
      "https://localhost/",
    ]) {
      const { fetcher, asked } = site({
        "https://example.test/go": () => new Response(null, { status: 302, headers: { location } }),
      });
      expect(await message(fetchPage("https://example.test/go", { fetcher }))).toMatch(
        /https:\/\/|openbare website/,
      );
      expect(asked).toHaveLength(1);
    }
  });

  it("stops after three redirects", async () => {
    const pages: Record<string, () => Response> = {};
    for (let hop = 0; hop < 5; hop++) {
      pages[`https://example.test/${hop}`] = () =>
        new Response(null, { status: 302, headers: { location: `/${hop + 1}` } });
    }
    const { fetcher, asked } = site(pages);
    expect(await message(fetchPage("https://example.test/0", { fetcher }))).toContain(
      "te vaak doorgestuurd",
    );
    expect(asked).toHaveLength(4);
  });

  it.each([401, 403, 429, 451])(
    "says the site does not let itself be read on %i",
    async (status) => {
      const { fetcher } = site({ "https://example.test/p": () => html("nee", { status }) });
      expect(await message(fetchPage("https://example.test/p", { fetcher }))).toBe(
        "Deze site laat zich niet uitlezen. Neem het recept over met de hand.",
      );
    },
  );

  it("treats a bot challenge as a site that does not let itself be read", async () => {
    const { fetcher } = site({
      "https://example.test/p": () =>
        html("<title>Just a moment...</title>", { headers: { "cf-mitigated": "challenge" } }),
    });
    expect(await message(fetchPage("https://example.test/p", { fetcher }))).toContain(
      "laat zich niet uitlezen",
    );
  });

  it("says when the page cannot be opened", async () => {
    const { fetcher } = site({ "https://example.test/p": () => html("weg", { status: 404 }) });
    expect(await message(fetchPage("https://example.test/p", { fetcher }))).toBe(
      "Deze pagina kon ik niet openen (404).",
    );
    const broken: Fetcher = async () => {
      throw new TypeError("network");
    };
    expect(await message(fetchPage("https://example.test/p", { fetcher: broken }))).toBe(
      "Deze pagina kon ik niet openen.",
    );
  });

  it("only takes html", async () => {
    const { fetcher } = site({
      "https://example.test/p.pdf": () =>
        new Response("%PDF", { headers: { "content-type": "application/pdf" } }),
    });
    expect(await message(fetchPage("https://example.test/p.pdf", { fetcher }))).toBe(
      "Dit is geen webpagina.",
    );
  });

  it("stops reading a page that is too big", async () => {
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 64 * 1024;
        controller.enqueue(new Uint8Array(64 * 1024).fill(97));
        if (sent > maxPageBytes * 4) controller.close();
      },
    });
    const { fetcher } = site({
      "https://example.test/big": () =>
        new Response(stream, { headers: { "content-type": "text/html" } }),
    });
    expect(await message(fetchPage("https://example.test/big", { fetcher }))).toBe(
      "Deze pagina is te groot.",
    );
    expect(sent).toBeLessThan(maxPageBytes * 2);
  });

  it("gives up after the timeout", async () => {
    const slow: Fetcher = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    expect(
      await message(fetchPage("https://example.test/p", { fetcher: slow, timeoutMs: 20 })),
    ).toBe("Deze pagina reageert te traag.");
  });
});
