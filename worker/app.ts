import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import {
  basketBody,
  basketResolveBody,
  cartAddBody,
  chapterBody,
  chapterOrderBody,
  dayThemeBody,
  fixedGroceryBody,
  freezerItemBody,
  freezerItemsBody,
  freezerLeftoverBody,
  historyConfirmBody,
  labelBody,
  menuAddBody,
  menuDayBody,
  menuIdeaBody,
  menuIdeaPinBody,
  menuIdeasBody,
  menuWeekBody,
  pantryBody,
  picnicChoiceBody,
  picnicCodeBody,
  picnicLoginBody,
  picnicProposalsBody,
  pushDeviceBody,
  pushEndpointBody,
  recipeBody,
  shoppingCategoryBody,
  shoppingMarkBody,
  unitBody,
  unitOrder,
} from "../shared/schema.ts";
import { addDays, amsterdamToday, isDate } from "../shared/week.ts";
import {
  aiUsage,
  approveCandidate,
  discardCandidate,
  generateCandidate,
  serveCandidate,
} from "./ai.ts";
import { createAuth } from "./auth/auth.ts";
import { isEditor } from "./auth/editors.ts";
import { notifyNewComment } from "./comment-push.ts";
import {
  addComment,
  commentBody,
  deleteComment,
  listComments,
  updateComment,
} from "./db/comments.ts";
import {
  createChapter,
  createLabel,
  createRecipe,
  deleteChapter,
  deleteLabel,
  deleteRecipe,
  InputError,
  orderChapter,
  updateChapter,
  updateLabel,
  updateRecipe,
} from "./db/editing.ts";
import {
  addFreezerItems,
  addIdeas,
  addLeftover,
  addRecipeIdea,
  deleteFreezerItem,
  deleteIdea,
  listFreezer,
  listIdeas,
  pinIdea,
  removeRecipeIdea,
  updateFreezerItem,
  updateIdea,
} from "./db/lists.ts";
import {
  addRecipeToDay,
  getHistory,
  getLastEaten,
  getMonthDates,
  getRecipeInfo,
  getThemes,
  getWeek,
  putDay,
  putTheme,
  putWeek,
} from "./db/menu.ts";
import { deleteDevice, deleteDeviceById, findDevice, findSettings, saveDevice } from "./db/push.ts";
import { getRecipe, listChapters, listLabels, listRecipes } from "./db/recipes.ts";
import {
  addFixed,
  deleteFixed,
  getShoppingList,
  listFixed,
  listNever,
  listPantry,
  markLine,
  setCategory,
  setPantry,
  updateFixed,
} from "./db/shopping.ts";
import { createUnit, deleteUnit, listUnits, reorderUnits, updateUnit } from "./db/units.ts";
import { listVersions, restoreVersion } from "./db/versions.ts";
import { isAllowedHost } from "./host.ts";
import { importFromLink, importLinkBody } from "./import-link.ts";
import { addAiLinks, removeAiLinks, suggestBody, suggestLinks } from "./links.ts";
import { bookPdf, recipePdf } from "./pdf.ts";
import { removePhoto, servePhoto, storePhoto } from "./photos.ts";
import { addToPicnicCart, basket, resolveBasket } from "./picnic/cart.ts";
import { confirmSuggestions, historySuggestions } from "./picnic/history.ts";
import {
  checkPicnic,
  confirmPicnicCode,
  linkPicnic,
  picnicEnabled,
  picnicStatus,
  unlinkPicnic,
} from "./picnic/link.ts";
import {
  backfillImages,
  chooseProduct,
  chooseProducts,
  listChoices,
  proposeProducts,
  searchPicnic,
} from "./picnic/products.ts";
import { basketCount, replaceAppItems } from "./picnic/replace.ts";
import { pushConfigured, sendPush } from "./push.ts";

interface Editor {
  id: string;
  email: string;
}

export const app = new Hono<{ Bindings: Env; Variables: { editor: Editor } }>().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

// Login and editing only on the app's own host (and local development).
app.use("/auth/*", async (c, next) => {
  if (!isAllowedHost(new URL(c.req.url).hostname, c.env)) {
    return c.json({ error: "Not found" }, 404);
  }
  await next();
});
app.use("/edit/*", async (c, next) => {
  if (!isAllowedHost(new URL(c.req.url).hostname, c.env)) {
    return c.json({ error: "Not found" }, 404);
  }
  await next();
});

app.on(["GET", "POST"], "/auth/*", (c) => createAuth(c.env, c.req.raw).handler(c.req.raw));

// Everything that writes lives under /api/edit and needs an editor session. Reads stay public.
// Everything that writes lives under /api/edit and needs an editor session. Reads stay public,
// except the week menu under /api/menu, which is private to the editors for reading too.
const requireEditor = createMiddleware<{ Bindings: Env; Variables: { editor: Editor } }>(
  async (c, next) => {
    // SameSite=Lax does not stop requests from sibling subdomains, so writes must come from here.
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const origin = c.req.header("origin");
      if (origin !== new URL(c.req.url).origin) {
        return c.json({ error: "Forbidden" }, 403);
      }
    }
    const session = await createAuth(c.env, c.req.raw).api.getSession({
      headers: c.req.raw.headers,
    });
    if (!session || !isEditor(c.env, session.user.email)) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    c.set("editor", { id: session.user.id, email: session.user.email });
    await next();
  },
);

app.use("/edit/*", requireEditor);

app.use("/menu/*", async (c, next) => {
  if (!isAllowedHost(new URL(c.req.url).hostname, c.env)) {
    return c.json({ error: "Not found" }, 404);
  }
  await next();
  c.header("cache-control", "private, no-store");
});
app.use("/menu/*", requireEditor);

app.get("/menu/weeks/:week", async (c) => c.json(await getWeek(c.env, c.req.param("week"))));

app.get("/menu/themes", async (c) => c.json(await getThemes(c.env)));

app.put("/menu/themes/:weekday{[1-7]}", async (c) => {
  await putTheme(c.env, Number(c.req.param("weekday")), await parse(c.req.raw, dayThemeBody));
  return c.json({ weekday: Number(c.req.param("weekday")) });
});

app.get("/menu/history", async (c) => {
  const before = c.req.query("before") ?? "";
  const weeks = Math.min(Math.max(Number(c.req.query("weeks") ?? 8) || 8, 1), 26);
  return c.json(await getHistory(c.env, before, weeks));
});

app.get("/menu/months/:month", async (c) =>
  c.json(await getMonthDates(c.env, c.req.param("month"))),
);

app.get("/menu/eaten", async (c) => c.json(await getLastEaten(c.env, c.req.query("today") ?? "")));

app.get("/menu/recipes/:slug", async (c) =>
  c.json(await getRecipeInfo(c.env, c.req.param("slug"), c.req.query("today") ?? "")),
);

app.post("/menu/recipes/:slug/idea", async (c) => {
  const { idea, created } = await addRecipeIdea(
    c.env,
    c.req.param("slug"),
    menuToday(c.req.header("x-today")),
    c.get("editor").email,
  );
  return c.json(idea, created ? 201 : 200);
});

app.delete("/menu/recipes/:slug/idea", async (c) => {
  const removed = await removeRecipeIdea(
    c.env,
    c.req.param("slug"),
    menuToday(c.req.header("x-today")),
  );
  return c.json({ removed });
});

app.post("/menu/days/:date/recipes", async (c) => {
  const { recipe } = await parse(c.req.raw, menuAddBody);
  await addRecipeToDay(
    c.env,
    c.req.param("date"),
    recipe,
    c.get("editor").email,
    menuToday(c.req.header("x-today")),
  );
  return c.json({ date: c.req.param("date") }, 201);
});

app.put("/menu/weeks/:week", async (c) => {
  const week = c.req.param("week");
  const { days } = await parse(c.req.raw, menuWeekBody);
  await putWeek(c.env, week, days, c.get("editor").email);
  return c.json({ week });
});

app.put("/menu/days/:date", async (c) => {
  const date = c.req.param("date");
  await putDay(c.env, date, await parse(c.req.raw, menuDayBody), c.get("editor").email);
  return c.json({ date });
});

// The household's "today", for the planned state and what happens after the day. The app sends
// its local date in a header, so the URL and with it the offline copy stay the same. Only a date
// within a day of the server's date counts: a clock set ahead would count the freezer down early.
function menuToday(header: string | undefined): string {
  const server = amsterdamToday();
  if (header && isDate(header) && [-1, 0, 1].some((days) => addDays(server, days) === header)) {
    return header;
  }
  return server;
}

app.get("/menu/ideas", async (c) =>
  c.json(await listIdeas(c.env, menuToday(c.req.header("x-today")))),
);

app.post("/menu/ideas", async (c) => {
  const { kind, items } = await parse(c.req.raw, menuIdeasBody);
  return c.json(await addIdeas(c.env, kind, items, c.get("editor").email), 201);
});

app.put("/menu/ideas/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await updateIdea(c.env, id, await parse(c.req.raw, menuIdeaBody));
  return c.json({ id });
});

app.patch("/menu/ideas/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  const { pinned } = await parse(c.req.raw, menuIdeaPinBody);
  await pinIdea(c.env, id, pinned);
  return c.json({ id, pinned });
});

app.delete("/menu/ideas/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await deleteIdea(c.env, id);
  return c.json({ id });
});

app.get("/menu/freezer", async (c) =>
  c.json(await listFreezer(c.env, menuToday(c.req.header("x-today")))),
);

app.post("/menu/freezer/leftover", async (c) => {
  const body = await parse(c.req.raw, freezerLeftoverBody);
  return c.json(await addLeftover(c.env, body, c.get("editor").email), 201);
});

app.post("/menu/freezer", async (c) => {
  const { items } = await parse(c.req.raw, freezerItemsBody);
  return c.json(await addFreezerItems(c.env, items, c.get("editor").email), 201);
});

app.put("/menu/freezer/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await updateFreezerItem(c.env, id, await parse(c.req.raw, freezerItemBody));
  return c.json({ id });
});

app.delete("/menu/freezer/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await deleteFreezerItem(c.env, id);
  return c.json({ id });
});

// The shopping list of a week (TASK-72).
app.get("/menu/shopping/fixed", async (c) => c.json(await listFixed(c.env)));

app.post("/menu/shopping/fixed", async (c) =>
  c.json(await addFixed(c.env, await parse(c.req.raw, fixedGroceryBody)), 201),
);

app.put("/menu/shopping/fixed/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await updateFixed(c.env, id, await parse(c.req.raw, fixedGroceryBody));
  return c.json({ id });
});

app.delete("/menu/shopping/fixed/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await deleteFixed(c.env, id);
  return c.json({ id });
});

app.put("/menu/shopping/categories", async (c) => {
  const { name, category } = await parse(c.req.raw, shoppingCategoryBody);
  return c.json({ key: await setCategory(c.env, name, category), category });
});

app.get("/menu/shopping/pantry", async (c) => c.json(await listPantry(c.env)));

app.get("/menu/shopping/never", async (c) => c.json(await listNever(c.env)));

app.put("/menu/shopping/pantry", async (c) => {
  const body = await parse(c.req.raw, pantryBody);
  const state = "state" in body ? body.state : body.pantry ? "pantry" : "list";
  return c.json({
    key: await setPantry(c.env, body.name, state),
    pantry: state === "pantry",
    state,
  });
});

app.get("/menu/shopping/:week", async (c) =>
  c.json(await getShoppingList(c.env, c.req.param("week"))),
);

app.put("/menu/shopping/:week/marks", async (c) => {
  const week = c.req.param("week");
  const mark = await parse(c.req.raw, shoppingMarkBody);
  await markLine(c.env, week, mark, c.get("editor").email);
  return c.json({ week, key: mark.key });
});

// The household's Picnic account (TASK-95). The kill switch turns everything but the status off.
app.get("/menu/picnic", async (c) => c.json(await picnicStatus(c.env)));

app.use("/menu/picnic/*", async (c, next) => {
  if (!picnicEnabled(c.env)) return c.json({ error: "Picnic staat uit." }, 503);
  await next();
});
app.delete("/menu/picnic", async (c) => {
  if (!picnicEnabled(c.env)) return c.json({ error: "Picnic staat uit." }, 503);
  return c.json(await unlinkPicnic(c.env));
});

app.post("/menu/picnic/login", async (c) => {
  const { email, password } = await parse(c.req.raw, picnicLoginBody);
  return c.json(await linkPicnic(c.env, email, password, c.get("editor").email));
});

app.post("/menu/picnic/code", async (c) => {
  const { code } = await parse(c.req.raw, picnicCodeBody);
  return c.json(await confirmPicnicCode(c.env, code, c.get("editor").email));
});

app.post("/menu/picnic/check", async (c) => c.json(await checkPicnic(c.env)));

// A Picnic product per ingredient name (TASK-96).
app.get("/menu/picnic/search", async (c) =>
  c.json(await searchPicnic(c.env, c.req.query("q") ?? "")),
);

app.get("/menu/picnic/products", async (c) => c.json(await listChoices(c.env)));

// Photos for products chosen before they were kept (TASK-109), a few per call.
app.post("/menu/picnic/products/images", async (c) => c.json(await backfillImages(c.env)));

app.put("/menu/picnic/products", async (c) => {
  const body = await parse(c.req.raw, picnicChoiceBody);
  const editor = c.get("editor").email;
  return c.json(
    "products" in body
      ? await chooseProducts(c.env, body.name, body.products, editor)
      : await chooseProduct(c.env, body.name, body.product, editor),
  );
});

// "Naar Picnic": the preview of the week and adding it to the cart (TASK-97).
app.post("/menu/picnic/basket", async (c) => {
  const { week } = await parse(c.req.raw, basketBody);
  return c.json({ week, lines: await basket(c.env, week) });
});

app.post("/menu/picnic/basket/resolve", async (c) => {
  const { week, keys } = await parse(c.req.raw, basketResolveBody);
  return c.json({ lines: await resolveBasket(c.env, week, keys) });
});

// TASK-110: how full the basket is before adding, and taking out only what the app added.
app.get("/menu/picnic/cart", async (c) => c.json(await basketCount(c.env)));

app.post("/menu/picnic/cart/replace", async (c) =>
  c.json({ results: await replaceAppItems(c.env) }),
);

app.post("/menu/picnic/cart", async (c) => {
  const { week, items } = await parse(c.req.raw, cartAddBody);
  return c.json({ results: await addToPicnicCart(c.env, week, items, c.get("editor").email) });
});

// Suggestions from earlier deliveries and "Leg vast" (TASK-98).
app.post("/menu/picnic/history/suggestions", async (c) => c.json(await historySuggestions(c.env)));

app.post("/menu/picnic/history/confirm", async (c) => {
  const { items } = await parse(c.req.raw, historyConfirmBody);
  return c.json(await confirmSuggestions(c.env, items, c.get("editor").email));
});

app.post("/menu/picnic/proposals", async (c) => {
  const { names } = await parse(c.req.raw, picnicProposalsBody);
  return c.json(await proposeProducts(c.env, names));
});

// Freezer reminders per device. Endpoints are secret capability URLs, so they travel in bodies
// (never in URLs or logs) and every lookup is scoped to the signed-in editor.
app.use("/push/*", async (c, next) => {
  if (!isAllowedHost(new URL(c.req.url).hostname, c.env)) {
    return c.json({ error: "Not found" }, 404);
  }
  if (!pushConfigured(c.env)) {
    return c.json({ error: "Herinneringen zijn nog niet ingesteld." }, 503);
  }
  await next();
  c.header("cache-control", "private, no-store");
});
app.use("/push/*", requireEditor);

app.get("/push/key", (c) => c.json({ publicKey: c.env.VAPID_PUBLIC_KEY }));

app.put("/push/devices", async (c) => {
  const body = await parse(c.req.raw, pushDeviceBody);
  return c.json(await saveDevice(c.env.DB, c.get("editor").id, body));
});

app.post("/push/devices/find", async (c) => {
  const { endpoint } = await parse(c.req.raw, pushEndpointBody);
  return c.json(await findSettings(c.env.DB, c.get("editor").id, endpoint));
});

app.delete("/push/devices", async (c) => {
  const { endpoint } = await parse(c.req.raw, pushEndpointBody);
  await deleteDevice(c.env.DB, c.get("editor").id, endpoint);
  return c.body(null, 204);
});

app.post("/push/devices/test", async (c) => {
  const { endpoint } = await parse(c.req.raw, pushEndpointBody);
  const device = await findDevice(c.env.DB, c.get("editor").id, endpoint);
  if (!device) return c.json({ error: "Dit apparaat staat niet aan voor herinneringen." }, 404);
  const result = await sendPush(
    c.env,
    device,
    {
      title: "Testmelding",
      body: "Zo ziet een herinnering uit de vriezer eruit.",
      url: "/weekmenu",
      tag: "test",
    },
    60,
  );
  if (result === "gone") {
    await deleteDeviceById(c.env.DB, device.id);
    return c.json(
      { error: "Dit apparaat is niet meer aangemeld. Zet de herinnering opnieuw aan." },
      410,
    );
  }
  if (result === "failed") return c.json({ error: "De pushdienst gaf een fout." }, 502);
  return c.json({ sent: true });
});

app.get("/chapters", async (c) => c.json(await listChapters(c.env.DB)));

app.get("/labels", async (c) => c.json(await listLabels(c.env.DB)));

app.get("/units", async (c) => c.json(await listUnits(c.env.DB)));

app.get("/recipes", async (c) => c.json(await listRecipes(c.env.DB)));

app.get("/recipes/:slug", async (c) => {
  const recipe = await getRecipe(c.env.DB, c.req.param("slug"));
  return recipe ? c.json(recipe) : c.json({ error: "Not found" }, 404);
});

const generateBody = z.strictObject({
  model: z.enum(["4b", "9b"]),
  hint: z.string().max(200, "De aanwijzing mag hooguit 200 tekens zijn.").optional(),
});
const approveBody = z.strictObject({ candidate: z.string().min(1).max(120) });

async function parse<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await request.json().catch(() => {
    throw new InputError("De invoer is geen geldige JSON.");
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    throw new InputError(`${issue?.message ?? "Ongeldige invoer"}${where}`);
  }
  return result.data;
}

app.post("/edit/recipes", async (c) => {
  const slug = await createRecipe(
    c.env.DB,
    await parse(c.req.raw, recipeBody),
    c.get("editor").email,
  );
  return c.json({ slug }, 201);
});

app.put("/edit/recipes/:slug", async (c) => {
  const slug = c.req.param("slug");
  await updateRecipe(c.env.DB, slug, await parse(c.req.raw, recipeBody), c.get("editor").email);
  return c.json({ slug });
});

app.delete("/edit/recipes/:slug", async (c) => {
  const photoKey = await deleteRecipe(c.env.DB, c.req.param("slug"));
  if (photoKey) await c.env.PHOTOS.delete(photoKey);
  return c.body(null, 204);
});

app.post("/edit/chapters", async (c) => {
  const slug = await createChapter(c.env.DB, await parse(c.req.raw, chapterBody));
  return c.json({ slug }, 201);
});

app.put("/edit/chapters/:slug", async (c) => {
  await updateChapter(c.env.DB, c.req.param("slug"), await parse(c.req.raw, chapterBody));
  return c.json({ slug: c.req.param("slug") });
});

app.put("/edit/chapters/:slug/order", async (c) => {
  const { recipes } = await parse(c.req.raw, chapterOrderBody);
  await orderChapter(c.env.DB, c.req.param("slug"), recipes);
  return c.body(null, 204);
});

app.delete("/edit/chapters/:slug", async (c) => {
  await deleteChapter(c.env.DB, c.req.param("slug"));
  return c.body(null, 204);
});

app.post("/edit/labels", async (c) => {
  const slug = await createLabel(c.env.DB, await parse(c.req.raw, labelBody));
  return c.json({ slug }, 201);
});

app.put("/edit/labels/:slug", async (c) => {
  await updateLabel(c.env.DB, c.req.param("slug"), await parse(c.req.raw, labelBody));
  return c.json({ slug: c.req.param("slug") });
});

app.delete("/edit/labels/:slug", async (c) => {
  await deleteLabel(c.env.DB, c.req.param("slug"), c.get("editor").email);
  return c.body(null, 204);
});

app.post("/edit/units", async (c) => {
  const id = await createUnit(c.env.DB, await parse(c.req.raw, unitBody));
  return c.json({ id }, 201);
});

app.put("/edit/units/order", async (c) => {
  await reorderUnits(c.env.DB, (await parse(c.req.raw, unitOrder)).ids);
  return c.json({ ok: true });
});

app.put("/edit/units/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  await updateUnit(c.env.DB, id, await parse(c.req.raw, unitBody), c.get("editor").email);
  return c.json({ id });
});

app.delete("/edit/units/:id{[0-9]+}", async (c) => {
  await deleteUnit(c.env.DB, Number(c.req.param("id")));
  return c.body(null, 204);
});

app.get("/photos/:key", (c) => servePhoto(c.env.PHOTOS, c.req.param("key")));

app.get("/pdf/boek", (c) => bookPdf(c.req.raw, c.env));

app.get("/pdf/recept/:slug", (c) => recipePdf(c.req.raw, c.env, c.req.param("slug")));

app.put("/edit/recipes/:slug/photo", async (c) => {
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  const photoKey = await storePhoto(c.env, c.req.param("slug"), bytes, "upload");
  return c.json({ photoKey, photoSource: "upload" });
});

app.get("/edit/recipes/:slug/versions", async (c) => {
  const versions = await listVersions(c.env, c.req.param("slug"));
  c.header("cache-control", "private, no-store");
  return c.json(versions);
});

app.post("/edit/recipes/:slug/versions/:id{[0-9]+}/restore", async (c) => {
  const slug = c.req.param("slug");
  await restoreVersion(c.env, slug, Number(c.req.param("id")), c.get("editor").email);
  return c.json({ slug });
});

// Comments on recipes: a log for editors only; the public recipe API never includes them.
app.get("/edit/recipes/:slug/comments", async (c) => {
  c.header("cache-control", "private, no-store");
  return c.json(await listComments(c.env, c.req.param("slug"), c.get("editor").id));
});

app.post("/edit/recipes/:slug/comments", async (c) => {
  const body = await parse(c.req.raw, commentBody);
  const editor = c.get("editor");
  const id = await addComment(c.env.DB, c.req.param("slug"), editor.id, body);
  // The other editors hear of it after the response; a push problem never touches the comment.
  c.executionCtx.waitUntil(notifyNewComment(c.env, c.req.param("slug"), editor.id, body));
  return c.json({ id }, 201);
});

app.put("/edit/comments/:id{[0-9]+}", async (c) => {
  const body = await parse(c.req.raw, commentBody);
  await updateComment(c.env.DB, Number(c.req.param("id")), c.get("editor").id, body);
  return c.json({ ok: true });
});

app.delete("/edit/comments/:id{[0-9]+}", async (c) => {
  await deleteComment(c.env.DB, Number(c.req.param("id")), c.get("editor").id);
  return c.body(null, 204);
});

app.get("/edit/ai/usage", async (c) => c.json(await aiUsage(c.env.DB)));

// "Van een link": a proposal for a new recipe from a recipe page; the editor saves it.
app.post("/edit/import/link", async (c) => {
  const { url } = await parse(c.req.raw, importLinkBody);
  return c.json(await importFromLink(c.env, url));
});

app.post("/edit/links/suggest", async (c) =>
  c.json(await suggestLinks(c.env, await parse(c.req.raw, suggestBody))),
);

// The backfill in Mijn: suggestions for one stored recipe, saved at once as AI links.
app.post("/edit/recipes/:slug/links/ai", async (c) =>
  c.json(
    await addAiLinks(
      c.env,
      c.req.param("slug"),
      await c.req.json().catch(() => null),
      c.get("editor").email,
    ),
  ),
);

app.delete("/edit/links/ai", async (c) =>
  c.json(await removeAiLinks(c.env, c.get("editor").email)),
);

app.post("/edit/recipes/:slug/photo/generate", async (c) => {
  const { model, hint } = await parse(c.req.raw, generateBody);
  return c.json(await generateCandidate(c.env, c.req.param("slug"), model, hint));
});

app.get("/edit/ai/candidates/:id", (c) => serveCandidate(c.env, c.req.param("id")));

app.delete("/edit/ai/candidates/:id", async (c) => {
  await discardCandidate(c.env, c.req.param("id"));
  return c.body(null, 204);
});

app.post("/edit/recipes/:slug/photo/approve", async (c) => {
  const { candidate } = await parse(c.req.raw, approveBody);
  const photoKey = await approveCandidate(c.env, c.req.param("slug"), candidate);
  return c.json({ photoKey });
});

app.delete("/edit/recipes/:slug/photo", async (c) => {
  await removePhoto(c.env, c.req.param("slug"));
  return c.body(null, 204);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  if (error instanceof InputError) {
    return c.json({ error: error.message }, error.status);
  }
  console.error(error);
  return c.json({ error: "Internal error" }, 500);
});
