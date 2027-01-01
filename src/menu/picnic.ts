import type {
  BasketLine,
  CartResult,
  HistorySuggestion,
  PicnicChoice,
  PicnicChoiceProduct,
  PicnicProduct,
  PicnicSearch,
  PicnicStatus,
} from "../../shared/types.ts";

// The Picnic product per shopping line (TASK-96). Picnic can be off, unlinked or down; then the
// list keeps working and only the Picnic part of a line says so.

export class PicnicError extends Error {
  /** The link expired or is gone: someone links again in Mijn. */
  unlinked: boolean;

  constructor(message: string, unlinked = false) {
    super(message);
    this.unlinked = unlinked;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/menu/picnic${path}`, {
      method,
      headers: { "content-type": "application/json", accept: "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new PicnicError("Picnic doet het nu niet.");
  }
  if (!response.ok) {
    // The server's own Dutch sentence when it has one.
    const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
    const said = typeof data?.error === "string" ? data.error : null;
    if (response.status === 409) {
      throw new PicnicError(said ?? "De koppeling met Picnic is verlopen.", true);
    }
    throw new PicnicError(said ?? "Picnic doet het nu niet.");
  }
  return (await response.json()) as T;
}

export const fetchPicnicStatus = () => call<PicnicStatus>("GET", "");

export const searchPicnic = (query: string) =>
  call<PicnicSearch>("GET", `/search?q=${encodeURIComponent(query)}`);

export const fetchChoices = () => call<Record<string, PicnicChoice>>("GET", "/products");

/** Puts a remembered choice back as it was, such as after 'Ongedaan maken': the whole set. */
export const restoreChoice = (choice: PicnicChoice) =>
  call<PicnicChoice | null>("PUT", "/products", {
    name: choice.key,
    products:
      choice.products.length > 0
        ? choice.products
        : [
            {
              id: choice.productId,
              name: choice.name,
              brand: choice.brand,
              quantity: choice.quantity,
              count: null,
            },
          ],
  });

/** Remembers one or more products for a name (TASK-101); an empty list forgets it. */
export const chooseProducts = (name: string, products: PicnicChoiceProduct[]) =>
  call<PicnicChoice | null>(
    "PUT",
    "/products",
    products.length === 0 ? { name, product: null } : { name, products },
  );

export const chooseProduct = (name: string, product: PicnicProduct | null) =>
  call<PicnicChoice | null>(
    "PUT",
    "/products",
    product === null
      ? { name, product: null }
      : {
          name,
          product: {
            id: product.id,
            name: product.name,
            brand: product.brand,
            quantity: product.quantity,
          },
        },
  );

export const fetchBasket = (week: string) =>
  call<{ week: string; lines: BasketLine[] }>("POST", "/basket", { week });

export const resolveBasket = (week: string, keys: string[]) =>
  call<{ lines: BasketLine[] }>("POST", "/basket/resolve", { week, keys });

export const addToCart = (
  week: string,
  items: { key: string; productId: string; count: number; force?: boolean }[],
) => call<{ results: CartResult[] }>("POST", "/cart", { week, items });

/** How full the Picnic basket is, and how much of it the app added before (TASK-110). */
export const fetchCartCount = () => call<{ total: number; fromApp: number }>("GET", "/cart");

/** Takes only what the app added before out of the basket. */
export const replaceAppItems = () =>
  call<{ results: { productId: string; count: number; status: string; error?: string }[] }>(
    "POST",
    "/cart/replace",
  );

export const fetchSuggestions = () =>
  call<{ deliveries: number; suggestions: HistorySuggestion[] }>("POST", "/history/suggestions");

export const confirmSuggestions = (
  items: { name: string; product: { id: string; name: string; brand: null; quantity: string } }[],
) => call<{ saved: string[]; skipped: string[] }>("POST", "/history/confirm", { items });

export const fetchImages = () => call<{ found: number; left: number }>("POST", "/products/images");

/**
 * TASK-109: photos for products chosen before they were kept. Once per page, while some are
 * missing, a few calls one after another; any failure stops quietly and the list works on.
 */
export async function backfillImages(onFound: () => void, calls = 8): Promise<void> {
  let found = 0;
  for (let call = 0; call < calls; call += 1) {
    let answer: { found: number; left: number };
    try {
      answer = await fetchImages();
    } catch {
      break;
    }
    found += answer.found;
    if (answer.left === 0 || answer.found === 0) break;
  }
  if (found > 0) onFound();
}

/** Picnic's own link to the basket; it opens the app on a phone that has it. */
export const picnicCartUrl = "https://picnic.app/nl/link/cart";

/** "€ 2,49" */
export const formatPrice = (cents: number) =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
