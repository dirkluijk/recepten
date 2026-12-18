import { InputError } from "./db/editing.ts";

// Fetching a web page that an editor links to, for the recipe import (TASK-89). Any public https
// host may be asked, so every request is held to the same rules: a plain GET without cookies or
// credentials, redirects followed by hand with each hop checked again, a timeout, a size limit
// read from the stream, and html only. Deployed Workers already refuse private and internal
// addresses in fetch(); the checks here also hold locally and for names that point inward.

export const maxPageBytes = 2 * 1024 * 1024;
const maxRedirects = 3;
const defaultTimeoutMs = 10_000;

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

const blocked = () =>
  new InputError("Deze site laat zich niet uitlezen. Neem het recept over met de hand.", 502);

function isIpLiteral(host: string): boolean {
  return host.startsWith("[") || /^\d+(\.\d+){0,3}$/.test(host) || /^0x[0-9a-f]+$/i.test(host);
}

/** The parsed URL when it is a public https page this import may fetch; throws otherwise. */
export function checkPageUrl(text: string): URL {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    throw new InputError("Dit is geen link. Plak het adres van de receptpagina.");
  }
  if (url.protocol !== "https:") {
    throw new InputError("Alleen links die met https:// beginnen kan ik ophalen.");
  }
  if (url.username || url.password) {
    throw new InputError("Gebruik een link zonder inlognaam of wachtwoord.");
  }
  if (url.port) {
    throw new InputError("Een link met een eigen poort kan ik niet ophalen.");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    isIpLiteral(host) ||
    !host.includes(".") ||
    host === "localhost" ||
    /\.(localhost|local|internal|lan|home|arpa)$/.test(host)
  ) {
    throw new InputError("Dit is geen openbare website.");
  }
  url.hash = "";
  return url;
}

async function readLimited(response: Response): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxPageBytes) throw new InputError("Deze pagina is te groot.");
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxPageBytes) {
      await reader.cancel();
      throw new InputError("Deze pagina is te groot.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const charset = /charset=["']?([\w-]+)/i.exec(response.headers.get("content-type") ?? "")?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/** Fetches a public html page by the rules above; the url is where it ended up. */
export async function fetchPage(
  link: string,
  {
    fetcher = (input, init) => fetch(input, init),
    timeoutMs = defaultTimeoutMs,
  }: { fetcher?: Fetcher; timeoutMs?: number } = {},
): Promise<{ url: string; html: string }> {
  let url = checkPageUrl(link);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    for (let hop = 0; ; hop++) {
      let response: Response;
      try {
        response = await fetcher(url.href, {
          method: "GET",
          redirect: "manual",
          // Only these headers: the Worker has no cookie jar, and nothing of the editor's request goes along.
          headers: {
            accept: "text/html,application/xhtml+xml;q=0.9",
            "accept-language": "nl,en;q=0.8",
          },
          signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted) throw new InputError("Deze pagina reageert te traag.", 504);
        console.error(error);
        throw new InputError("Deze pagina kon ik niet openen.", 502);
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) throw new InputError("Deze pagina kon ik niet openen.", 502);
        if (hop >= maxRedirects) {
          throw new InputError("Deze pagina wordt te vaak doorgestuurd.", 502);
        }
        url = checkPageUrl(new URL(location, url).href);
        continue;
      }
      // A login, a paywall or a bot check: the site does not want this read, so it is left alone.
      if ([401, 403, 429, 451].includes(response.status) || response.headers.has("cf-mitigated")) {
        await response.body?.cancel();
        throw blocked();
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new InputError(`Deze pagina kon ik niet openen (${response.status}).`, 502);
      }
      const type = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (!type.startsWith("text/html")) {
        await response.body?.cancel();
        throw new InputError("Dit is geen webpagina.");
      }
      try {
        return { url: url.href, html: await readLimited(response) };
      } catch (error) {
        if (controller.signal.aborted) throw new InputError("Deze pagina reageert te traag.", 504);
        throw error;
      }
    }
  } finally {
    clearTimeout(timer);
  }
}
