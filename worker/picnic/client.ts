import { InputError } from "../db/editing.ts";

// A small client for Picnic's app API, which Picnic does not publish or support (TASK-95). It
// follows the community client MRVDH/picnic-api (v5.13.0) for the host, the headers and the login.
// Only what linking and filling the cart need: login, the SMS code, logout, reading the user and
// adding a product to the cart; nothing that orders. Errors never carry the key, the password or Picnic's response body.

export const picnicApi = "https://storefront-prod.nl.picnicinternational.com/api/15";

/** Where Picnic serves its product images, as picnic-api's getImageUrl builds them. */
const picnicImages = `${picnicApi.split("/api/")[0]}/static/images/`;

/** The image id of a URL on Picnic's own image host, or null for anything else (TASK-105). */
export function picnicImageId(url: string | null | undefined): string | null {
  if (!url?.startsWith(picnicImages)) return null;
  const match = /^([A-Za-z0-9_-]{1,200})\/[a-z]+\.png$/.exec(url.slice(picnicImages.length));
  return match?.[1] ?? null;
}

/** A small image of a product by its Picnic image id. */
export const picnicImageUrl = (id: string) => `${picnicImages}${encodeURIComponent(id)}/small.png`;
const agent = "30100;1.255.0-15640;";
const timeout = 10_000;

export type PicnicFailure = "credentials" | "code" | "blocked" | "down" | "expired";

const messages: Record<PicnicFailure, { text: string; status: 400 | 502 | 504 }> = {
  credentials: { text: "Het e-mailadres of wachtwoord klopt niet.", status: 400 },
  code: { text: "Die code klopt niet.", status: 400 },
  blocked: {
    text: "Picnic laat ons nu even niet binnen. Probeer het later nog eens.",
    status: 502,
  },
  down: { text: "Picnic doet het nu niet. Probeer het later nog eens.", status: 502 },
  expired: { text: "De koppeling met Picnic is verlopen. Koppel opnieuw.", status: 400 },
};

/** A failed Picnic call, with a plain message for the editor. */
export class PicnicError extends InputError {
  failure: PicnicFailure;
  /**
   * True only when Picnic clearly turned the call down (a 4xx before doing it); false after no
   * answer, a timeout or a server error, when Picnic may have done it all the same.
   */
  answered: boolean;

  constructor(failure: PicnicFailure, answered = true) {
    super(messages[failure].text, messages[failure].status);
    this.failure = failure;
    this.answered = answered;
  }
}

interface Call {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  key?: string | null;
  deviceId: string;
}

async function send({ method, path, body, key, deviceId }: Call): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${picnicApi}${path}`, {
      method,
      headers: {
        "user-agent": "okhttp/4.9.0",
        "content-type": "application/json; charset=UTF-8",
        "accept-language": "nl",
        "x-picnic-agent": agent,
        "x-picnic-did": deviceId,
        ...(key ? { "x-picnic-auth": key } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new PicnicError("down", false);
  }
  if (response.ok) return response;
  const text = await response.text().catch(() => "");
  // A server error or a timeout says nothing about whether Picnic did it.
  if (response.status >= 500 || response.status === 408) throw new PicnicError("down", false);
  if (response.status === 403 && /<html[\s>]/i.test(text)) throw new PicnicError("blocked");
  const code = errorCode(text);
  if (code === "AUTH_INVALID_CRED") throw new PicnicError("credentials");
  if (code === "OTP_NOT_VALID" || code === "OTP_INVALID") throw new PicnicError("code");
  if (response.status === 401 || response.status === 403) throw new PicnicError("expired");
  throw new PicnicError("down");
}

function errorCode(text: string): string | null {
  try {
    const body = JSON.parse(text) as { error?: { code?: string }; code?: string } | null;
    return body?.error?.code ?? body?.code ?? null;
  } catch {
    return null;
  }
}

function authKey(response: Response): string {
  const key = response.headers.get("x-picnic-auth");
  if (!key) throw new PicnicError("down");
  return key;
}

/** The MD5 of the password that Picnic takes as `secret`; the password itself never leaves. */
async function secret(password: string): Promise<string> {
  const digest = await crypto.subtle.digest("MD5", new TextEncoder().encode(password));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function login(
  email: string,
  password: string,
  deviceId: string,
): Promise<{ key: string; needsCode: boolean }> {
  const response = await send({
    method: "POST",
    path: "/user/login",
    body: { key: email, secret: await secret(password), client_id: 30100 },
    deviceId,
  });
  const key = authKey(response);
  const body = (await response.json().catch(() => ({}))) as {
    second_factor_authentication_required?: boolean;
  };
  return { key, needsCode: body.second_factor_authentication_required === true };
}

export async function sendCode(key: string, deviceId: string): Promise<void> {
  await send({
    method: "POST",
    path: "/user/2fa/generate",
    body: { channel: "SMS" },
    key,
    deviceId,
  });
}

/** Checks the SMS code; Picnic answers with the key to use from now on. */
export async function verifyCode(key: string, code: string, deviceId: string): Promise<string> {
  return authKey(
    await send({ method: "POST", path: "/user/2fa/verify", body: { otp: code }, key, deviceId }),
  );
}

/** The account's e-mail address; also the check that the key still works. */
export async function readUser(key: string, deviceId: string): Promise<{ email: string | null }> {
  const response = await send({ method: "GET", path: "/user", key, deviceId });
  const body = (await response.json().catch(() => ({}))) as { contact_email?: string };
  return { email: body.contact_email?.trim().toLowerCase() || null };
}

/** Adds packs of one product to the cart; Picnic answers with the cart, which is not needed. */
export async function addToCart(
  key: string,
  deviceId: string,
  productId: string,
  count: number,
): Promise<void> {
  await send({
    method: "POST",
    path: "/cart/add_product",
    body: { product_id: productId, count },
    key,
    deviceId,
  });
}

interface RawCartLine {
  id?: string;
  items?: { id?: string; decorators?: { type?: string; quantity?: number }[] }[];
  decorators?: { type?: string; quantity?: number }[];
}

const quantityOf = (decorators: { type?: string; quantity?: number }[] | undefined) =>
  decorators?.find((decorator) => decorator.type === "QUANTITY")?.quantity;

/**
 * What is in the cart: per product id how many packs. An order line holds its articles; the count
 * is the QUANTITY decorator of the line or the article, after the cart's decorator_overrides.
 */
export async function readCart(key: string, deviceId: string): Promise<Map<string, number>> {
  const response = await send({ method: "GET", path: "/cart", key, deviceId });
  const cart = (await response.json().catch(() => ({}))) as {
    items?: RawCartLine[];
    decorator_overrides?: Record<string, { type?: string; quantity?: number }[]>;
  };
  const overrides = cart.decorator_overrides ?? {};
  const counts = new Map<string, number>();
  for (const line of cart.items ?? []) {
    for (const article of line.items ?? []) {
      if (!article.id) continue;
      const count =
        quantityOf(overrides[article.id]) ??
        quantityOf(line.id ? overrides[line.id] : undefined) ??
        quantityOf(line.decorators) ??
        quantityOf(article.decorators) ??
        1;
      counts.set(article.id, (counts.get(article.id) ?? 0) + count);
    }
  }
  return counts;
}

/** Takes packs of one product out of the cart. Never anything else: no clearing, no ordering. */
export async function removeFromCart(
  key: string,
  deviceId: string,
  productId: string,
  count: number,
): Promise<void> {
  await send({
    method: "POST",
    path: "/cart/remove_product",
    body: { product_id: productId, count },
    key,
    deviceId,
  });
}

export interface RawOrderSummary {
  status?: string;
  creation_time?: string;
  delivery_time?: { start?: string } | null;
  orders?: { status?: string; creation_time?: string; cancellation_time?: string | null }[];
}

/** The deliveries with their orders, newest first (POST /deliveries/summary, all statuses). */
export async function readOrderSummaries(
  key: string,
  deviceId: string,
): Promise<RawOrderSummary[]> {
  const response = await send({
    method: "POST",
    path: "/deliveries/summary",
    body: [],
    key,
    deviceId,
  });
  const body = (await response.json().catch(() => null)) as unknown;
  if (!Array.isArray(body)) throw new PicnicError("down");
  return body as RawOrderSummary[];
}

export async function logout(key: string, deviceId: string): Promise<void> {
  await send({ method: "POST", path: "/user/logout", key, deviceId });
}
