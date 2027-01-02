import { execFileSync } from "node:child_process";
import {
  type BrowserContext,
  devices,
  expect,
  type Locator,
  type Page,
  test,
  webkit,
} from "@playwright/test";

function sql(command: string) {
  execFileSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      ".wrangler/e2e",
      "--command",
      command,
    ],
    { stdio: "ignore", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } },
  );
}

// Both tests use the two allowlisted test editors, so they run once, in order, on a clean slate.
test.describe.configure({ mode: "serial" });

// Editors open on the week menu by default (TASK-64). These tests start on the recipe book unless
// a test chooses otherwise.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("recepten.start")) localStorage.setItem("recepten.start", "book");
  });
});

test.beforeAll(() => {
  sql('DELETE FROM invites; DELETE FROM "user";');
});

function createInvite(email: string, origin: string, ...extra: string[]): string {
  return execFileSync(
    "node",
    ["scripts/invite.ts", email, "--state", ".wrangler/e2e", "--origin", origin, ...extra],
    { encoding: "utf8" },
  ).trim();
}

/** A platform authenticator such as Face ID, or a security key on usb, emulated by Chromium. */
async function addAuthenticator(
  context: BrowserContext,
  page: Page,
  transport: "internal" | "usb" = "internal",
): Promise<string> {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return authenticatorId;
}

async function removeAuthenticator(context: BrowserContext, page: Page, id: string) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: id });
}

test("an editor joins with an invite, adds a backup passkey and logs in again", async ({
  page,
  context,
  baseURL,
}) => {
  const email = `editor@example.test`;
  const firstDevice = await addAuthenticator(context, page);

  await page.goto(createInvite(email, baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(`Ingelogd als ${email}.`)).toBeVisible();
  await expect(page.locator(".passkeys li")).toHaveCount(1);

  // An unknown or used code does not sign anyone in.
  await page.goto("/welkom?code=onbekend-123");
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page.getByRole("alert")).toContainText("werkt niet");

  // Recovery: lose the first device, add a passkey on another one while still signed in.
  await page.goto("/account");
  await removeAuthenticator(context, page, firstDevice);
  await addAuthenticator(context, page);
  await page.getByRole("button", { name: "Passkey toevoegen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Passkey toegevoegd." })).toBeVisible();
  await expect(page.locator(".passkeys li")).toHaveCount(2);

  await page.getByRole("button", { name: "Log uit" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/inloggen$/);

  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(`Ingelogd als ${email}.`)).toBeVisible();
});

test("the session survives a reload of the offline-ready app", async ({
  page,
  context,
  baseURL,
}) => {
  await addAuthenticator(context, page);
  await page.goto(createInvite("partner@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/");
  // The service worker installs and fills its caches first; on a busy CI runner that takes longer.
  await expect(page.locator("html")).toHaveAttribute("data-offline", "ready", {
    timeout: 30_000,
  });
  expect(await page.evaluate("Boolean(navigator.serviceWorker.controller)")).toBe(true);

  const newPage = await context.newPage();
  await newPage.goto("/account");
  await expect(newPage.getByText("Ingelogd als partner@example.test.")).toBeVisible();

  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name.endsWith("session_token"));
  expect(session?.httpOnly).toBe(true);
  expect((session?.expires ?? 0) * 1000 - Date.now()).toBeGreaterThan(360 * 24 * 60 * 60 * 1000);

  const edit = await newPage.request.post("/api/edit/nothing-here", {
    data: {},
    headers: { origin: baseURL ?? "" },
  });
  expect(edit.status()).toBe(404);
  const anonymous = await newPage.request.fetch("/api/edit/recipes", {
    method: "POST",
    headers: { cookie: "", origin: baseURL ?? "" },
  });
  expect(anonymous.status()).toBe(401);
});

test("a day later the same invite link still works until a passkey exists", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  const link = createInvite("partner@example.test", baseURL ?? "");

  // First attempt: the invite was opened but no passkey was made.
  const first = await page.request.post("/api/auth/invite/redeem", {
    data: { code: new URL(link).searchParams.get("code") },
    headers: { origin: baseURL ?? "" },
  });
  expect(first.ok()).toBe(true);
  sql(`UPDATE "session" SET "createdAt" = ${Date.now() - 2 * 24 * 60 * 60 * 1000};`);

  await addAuthenticator(context, page);
  await page.goto(link);
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.locator(".passkeys li")).toHaveCount(1);

  // With a passkey in place the link is spent.
  await page.goto(link);
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page.getByRole("alert")).toContainText("werkt niet");
});

test("an older session confirms with its passkey before adding another", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  sql(`UPDATE "session" SET "createdAt" = ${Date.now() - 2 * 24 * 60 * 60 * 1000};`);
  await addAuthenticator(context, page, "usb");
  await page.reload();
  const sessionToken = async () =>
    (await context.cookies()).find((cookie) => cookie.name.endsWith("session_token"))?.value;
  const before = await sessionToken();
  await page.getByRole("button", { name: "Passkey toevoegen" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Passkey toegevoegd." })).toBeVisible();
  // The confirmation signed in again, which gives a new, fresh session.
  expect(await sessionToken()).not.toBe(before);
  await expect(page.locator(".passkeys li")).toHaveCount(2);
  await page.getByRole("button", { name: "Verwijder" }).first().click();
  await expect(page.locator(".passkeys li")).toHaveCount(1);
});

test("an editor who lost every device gets back in with a reset invite", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  const lostDevice = await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  const unusedOldLink = createInvite("editor@example.test", baseURL ?? "");

  await removeAuthenticator(context, page, lostDevice);
  const resetLink = createInvite("editor@example.test", baseURL ?? "", "--reset-passkeys");

  // The old session and the older invite are gone.
  await page.goto("/account");
  await expect(page).toHaveURL(/\/inloggen$/);
  await page.goto(unusedOldLink);
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page.getByRole("alert")).toContainText("werkt niet");

  await addAuthenticator(context, page);
  await page.goto(resetLink);
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.locator(".passkeys li")).toHaveCount(1);
});

test("an editor creates, changes and deletes a recipe", async ({ page, context, baseURL }) => {
  sql("DELETE FROM \"user\"; DELETE FROM recipes WHERE slug LIKE 'e2e-%';");
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/");
  await page.getByRole("button", { name: "Nieuw recept" }).click();
  await expect(page.getByRole("heading", { name: "Nieuw recept" })).toBeVisible();
  await page.getByLabel("Naam", { exact: true }).fill("E2E stoofpot");
  await page.getByLabel("Personen").fill("2-3");
  await page.getByLabel("Hoeveelheid 1", { exact: true }).fill("500");
  await page.getByLabel("Eenheid 1", { exact: true }).fill("g");
  await page.getByLabel("Ingrediënt 1", { exact: true }).fill("runderlappen");
  await page.getByLabel("Stap 1", { exact: true }).fill("Laat drie uur stoven.");
  await page.getByRole("switch", { name: "Tijdrovend" }).click();
  await page.getByRole("button", { name: "Bewaar" }).click();

  await expect(page).toHaveURL(/\/recept\/e2e-stoofpot$/);
  await expect(page.getByRole("status").filter({ hasText: "Opgeslagen" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "E2E stoofpot" })).toBeVisible();
  await expect(page.locator(".ingredients li").first()).toContainText("500 g runderlappen");
  await expect(page.locator(".recipe-head")).toContainText("Tijdrovend");

  await page.getByRole("banner").getByRole("button", { name: "Bewerken" }).click();
  await page.getByLabel("Naam", { exact: true }).fill("E2E stoofpot van oma");
  await page.getByRole("button", { name: "Bewaar" }).click();
  await expect(page).toHaveURL(/\/recept\/e2e-stoofpot$/);
  await expect(page.getByRole("heading", { level: 1, name: "E2E stoofpot van oma" })).toBeVisible();

  // TASK-46: the history shows both saves, newest first, with what changed.
  await page.getByRole("link", { name: "Geschiedenis" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Geschiedenis" })).toBeVisible();
  const versions = page.locator(".version");
  await expect(versions).toHaveCount(2);
  await expect(versions.first()).toContainText("Aangepast");
  await expect(versions.first()).toContainText("Titel: “E2E stoofpot” werd “E2E stoofpot van oma”");
  await expect(versions.last()).toContainText("Aangemaakt");

  // Putting the first version back makes a new version and brings the old title back.
  await versions.last().getByRole("button", { name: "Zet deze versie terug" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zet terug" }).click();
  await expect(versions).toHaveCount(3);
  await expect(versions.first()).toContainText("Teruggezet");
  await page.goto("/recept/e2e-stoofpot");
  await expect(
    page.getByRole("heading", { level: 1, name: "E2E stoofpot", exact: true }),
  ).toBeVisible();

  await page.getByRole("banner").getByRole("button", { name: "Bewerken" }).click();
  await page.getByRole("button", { name: "Recept verwijderen" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Verwijder" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /^E2E stoofpot/ })).toHaveCount(0);
});

test("anonymous visitors get the login sheet when they want to edit", async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/recept/linzencurry");
  await page.getByRole("banner").getByRole("button", { name: "Bewerken" }).click();

  const sheet = page.getByRole("dialog", { name: "Inloggen" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Alleen nodig om te bewerken.");

  await page.goto("/recept/linzencurry/bewerken");
  await expect(page.getByRole("heading", { level: 1, name: "Inloggen" })).toBeVisible();

  const write = await page.request.post("/api/edit/recipes", {
    data: {},
    headers: { origin: page.url().replace(/\/recept.*/, "") },
  });
  expect(write.status()).toBe(401);
  await page.close();
});

test("an editor adds a photo that stays visible offline, then removes it", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  // A 2400x1800 JPEG made in the browser; the editor scales it down to 1600x1200.
  const photo = (await page.evaluate(`(async () => {
    const canvas = new OffscreenCanvas(2400, 1800);
    const context2d = canvas.getContext("2d");
    context2d.fillStyle = "#c8553d";
    context2d.fillRect(0, 0, 2400, 1800);
    const blob = await canvas.convertToBlob({ type: "image/jpeg" });
    return [...new Uint8Array(await blob.arrayBuffer())];
  })()`)) as number[];

  await page.goto("/recept/linzencurry/bewerken");
  await page.getByLabel("Kies uit album").setInputFiles({
    name: "curry.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(photo),
  });
  const preview = page.locator(".photo-editor img");
  await expect(preview).toBeVisible();

  await page.goto("/recept/linzencurry");
  const hero = page.getByRole("img", { name: "Foto van Linzencurry" });
  await expect(hero).toBeVisible();
  const naturalSize = () =>
    hero.evaluate((element) => {
      const image = element as unknown as { naturalWidth: number; naturalHeight: number };
      return [image.naturalWidth, image.naturalHeight];
    });
  const size = await naturalSize();
  expect(size).toEqual([1600, 1200]);

  await context.setOffline(true);
  await page.reload();
  await expect(hero).toBeVisible();
  expect(await naturalSize()).toEqual([1600, 1200]);
  await context.setOffline(false);

  await page.goto("/recept/linzencurry/bewerken");
  await page.getByRole("button", { name: "Verwijder foto" }).click();
  await expect(page.getByText("Nog geen foto")).toBeVisible();
});

/** The element lies fully inside the viewport and inside its scrolling container. */
async function expectInSight(element: Locator, container: Locator) {
  const box = await element.boundingBox();
  const area = await container.boundingBox();
  const viewport = element.page().viewportSize();
  expect(box && area && viewport).toBeTruthy();
  if (!box || !area || !viewport) return;
  expect(box.y).toBeGreaterThanOrEqual(Math.max(0, area.y) - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(
    Math.min(viewport.height, area.y + area.height) + 1,
  );
}

/** A recipe dish and a free-text dish line up: same left edge and about the same height. */
async function expectSameRow(recipe: Locator, text: Locator) {
  const [a, b] = [await recipe.boundingBox(), await text.boundingBox()];
  expect(a && b).toBeTruthy();
  if (!a || !b) return;
  expect(Math.abs(a.x - b.x)).toBeLessThan(2);
  expect(Math.abs(a.height - b.height)).toBeLessThan(8);
}

test("the week menu is private, reads offline and is forgotten at logout", async ({
  page,
  context,
  baseURL,
  request,
}) => {
  sql(
    'DELETE FROM "user"; DELETE FROM menu_days; DELETE FROM menu_ideas; DELETE FROM freezer_items;',
  );
  const anonymous = await request.get("/api/menu/weeks/2026-W51");
  expect(anonymous.status()).toBe(401);

  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.waitForFunction("navigator.serviceWorker.controller !== null");

  await page.goto("/weekmenu");
  await expect(page.getByRole("heading", { level: 1, name: "Weekmenu" })).toBeVisible();
  const today = page.locator(".menu-day[aria-current='date']");
  await today.getByRole("button", { name: /aanpassen$/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Meer gasten" }).click();
  await sheet.getByRole("combobox", { name: "Recept of eigen tekst" }).fill("Appeltaartje");
  await sheet.getByRole("option", { name: "Appeltaartje", exact: true }).click();
  await sheet.getByRole("combobox", { name: "Nog een gerecht" }).fill("Restjes");
  await sheet.getByRole("option", { name: /Restjes.*eigen gerecht/ }).click();
  // On desktop the recipe page layout once leaked into a recipe dish (TASK-24).
  await expectSameRow(sheet.getByText("Appeltaartje"), sheet.getByText("Restjes"));
  await sheet.getByRole("button", { name: "Bewaar" }).click();
  const recipeDish = today.getByRole("link", { name: "Appeltaartje" });
  // A guest does not scale the recipe by itself: without its own number a dish is the whole recipe.
  await expect(recipeDish).toHaveAttribute("href", "/recept/appeltaartje");
  await expectSameRow(recipeDish, today.getByText("Restjes"));

  // "Zet op het weekmenu" on another recipe shows what is already planned per day.
  await page.goto("/recept/linzencurry");
  await page.getByRole("button", { name: "Zet op het weekmenu" }).click();
  const addSheet = page.getByRole("dialog", { name: "Linzencurry op het menu" });
  // The sheet opens on next week; today's dishes are one tap away.
  await addSheet.getByRole("button", { name: "Deze week" }).click();
  await expect(
    addSheet.locator(".add-menu-day").filter({ hasText: "Appeltaartje, Restjes" }),
  ).toHaveCount(1);
  await addSheet.getByRole("button", { name: "Annuleer" }).click();
  await page.goto("/weekmenu");

  // TASK-34: on a short screen the suggestions flip above the field and stay in sight.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 520 });
  await today.getByRole("button", { name: /aanpassen$/ }).click();
  const picker = page.getByRole("dialog").getByRole("combobox", { name: "Nog een gerecht" });
  await picker.scrollIntoViewIfNeeded();
  await picker.fill("a");
  const options = page.getByRole("dialog").getByRole("listbox");
  await expect(options).toBeVisible();
  await expectInSight(options, page.getByRole("dialog"));
  // On a phone the sheet is folded while searching (TASK-61): Klaar opens it up again.
  await page.getByRole("dialog").getByRole("button", { name: "Klaar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Annuleer" }).click();
  if (size) await page.setViewportSize(size);

  await context.setOffline(true);
  await page.reload();
  await expect(
    page.locator(".menu-day[aria-current='date']").getByRole("link", { name: "Appeltaartje" }),
  ).toBeVisible();
  // Next week was fetched in the background, so it opens offline without a visit before.
  await page.getByRole("button", { name: "Volgende week" }).click();
  await expect(page.locator(".week-switch strong")).toHaveText("Volgende week");
  await expect(page.locator(".menu-day")).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Opnieuw" })).toHaveCount(0);
  await context.setOffline(false);

  await page.goto("/account");
  await page.getByRole("button", { name: "Log uit" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect
    .poll(() =>
      page.evaluate<boolean>("caches.keys().then((keys) => keys.includes('recepten-menu'))"),
    )
    .toBe(false);
  await expect(page.locator(".tabbar")).toContainText("Zoeken");
});

test("Inspiratie and Vriezer are private and read offline", async ({
  page,
  context,
  baseURL,
  request,
}) => {
  sql(
    'DELETE FROM "user"; DELETE FROM menu_ideas; DELETE FROM freezer_items; DELETE FROM menu_days;',
  );
  expect((await request.get("/api/menu/ideas")).status()).toBe(401);
  expect((await request.get("/api/menu/freezer")).status()).toBe(401);

  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.waitForFunction("navigator.serviceWorker.controller !== null");

  await page.goto("/weekmenu");
  await page
    .getByRole("navigation", { name: "Weekmenu" })
    .getByRole("link", { name: "Inspiratie" })
    .click();
  await page.getByRole("textbox", { name: "Nieuw ideetje" }).fill("Bibimbap");
  await page.getByRole("textbox", { name: "Nieuw ideetje" }).press("Enter");
  await expect(page.getByRole("button", { name: "Pas Bibimbap aan" })).toBeVisible();

  await page.getByRole("link", { name: "Vriezer" }).click();
  await page.getByRole("textbox", { name: "Nieuw in de vriezer" }).fill("boontjes 2 zakken");
  await page.getByRole("textbox", { name: "Nieuw in de vriezer" }).press("Enter");
  await expect(page.getByText("2 zakken")).toBeVisible();
  const refreshed = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/menu/freezer") && response.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Meer Boontjes" }).click();
  await expect(page.getByText("3 zakken")).toBeVisible();
  await refreshed;
  // The service worker stores the answer just after it arrives; wait for that before going offline.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cached = await (await caches.open("recepten-menu")).match("/api/menu/freezer");
        return cached ? ((await cached.json()) as { count: number }[])[0]?.count : null;
      }),
    )
    .toBe(3);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("button", { name: "Pas Boontjes aan" })).toBeVisible();
  await expect(page.getByText("3 zakken")).toBeVisible();
  await page.getByRole("link", { name: "Inspiratie" }).click();
  await expect(page.getByRole("button", { name: "Pas Bibimbap aan" })).toBeVisible();
  await context.setOffline(false);

  // Plan two of the three bags on today's menu; the freezer shows what is planned.
  await page.goto("/weekmenu");
  await page
    .locator(".menu-day[aria-current='date']")
    .getByRole("button", { name: /aanpassen$/ })
    .click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("combobox", { name: "Recept of eigen tekst" }).click();
  await sheet.getByRole("option", { name: /Boontjes/ }).click();
  await sheet.getByRole("button", { name: "Meer Boontjes" }).click();
  await expect(sheet.getByText("2 van 3 zakken")).toBeVisible();
  await sheet.getByRole("button", { name: "Bewaar" }).click();
  await expect(sheet).toBeHidden();
  await page.goto("/weekmenu/vriezer");
  await expect(page.getByText("gepland 2 van 3")).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Log uit" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect
    .poll(() =>
      page.evaluate<boolean>("caches.keys().then((keys) => keys.includes('recepten-menu'))"),
    )
    .toBe(false);
});

test.describe("week menu layout while loading", () => {
  // Without the service worker the week requests reach the route below and can be slowed down.
  test.use({ serviceWorkers: "block", viewport: { width: 412, height: 900 } });

  test("the day rows keep their place when the week loads and when switching weeks", async ({
    page,
    context,
    baseURL,
  }) => {
    sql('DELETE FROM "user"; DELETE FROM menu_days;');
    await addAuthenticator(context, page);
    await page.goto(createInvite("editor@example.test", baseURL ?? ""));
    await page.getByRole("button", { name: "Maak passkey" }).click();
    await expect(page).toHaveURL(/\/account$/);

    const rows = () =>
      page.locator(".menu-day").evaluateAll((all) =>
        all.map((row) => {
          const box = row.getBoundingClientRect();
          return { top: Math.round(box.top), height: Math.round(box.height) };
        }),
      );
    const loading = page.getByRole("status", { name: "Weekmenu laden" });
    // A first visit remembers the day themes, as any visit after the first one has them.
    await page.goto("/weekmenu");
    await expect(page.getByRole("region", { name: "Plan deze week" })).toBeVisible();

    await page.route("**/api/menu/weeks/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.continue();
    });

    await page.reload();
    await expect(loading).toBeVisible();
    // The placeholder rows can be in the page a frame before they are laid out; measure them once
    // they have a size, also while the session is still checked (TASK-66).
    await expect.poll(async () => (await rows()).filter((row) => row.height > 0).length).toBe(7);
    const firstLoading = await rows();
    await expect(loading).toBeHidden();
    // This week is empty, so the plan bar shows, below the rows.
    const bar = page.getByRole("region", { name: "Plan deze week" });
    await expect(bar).toBeVisible();
    const firstLoaded = await rows();
    expect(firstLoaded).toHaveLength(7);
    expect(firstLoaded).toEqual(firstLoading);
    const last = firstLoaded[6];
    expect((await bar.boundingBox())?.y).toBeGreaterThanOrEqual(
      (last?.top ?? 0) + (last?.height ?? 0),
    );

    await page.getByRole("button", { name: "Volgende week" }).click();
    await expect(loading).toBeVisible();
    const switchLoading = await rows();
    await expect(loading).toBeHidden();
    const switchLoaded = await rows();
    expect(switchLoaded).toHaveLength(7);
    expect(switchLoaded).toEqual(switchLoading);
  });
});

/** Everything inside each day card and the save bar stays within the card and the screen. */
async function planFits(page: Page): Promise<string[]> {
  await page.goto("/weekmenu/plannen");
  await expect(page.getByRole("button", { name: "Bewaar week" })).toBeVisible();
  await expect(page.locator(".plan-day").first().getByRole("combobox")).toBeVisible();
  return page.evaluate<string[]>(`(() => {
    const problems = [];
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > width + 1) {
      problems.push("page scrolls sideways: " + document.documentElement.scrollWidth + " > " + width);
    }
    for (const box of document.querySelectorAll(".plan-day, .plan-save")) {
      const outer = box.getBoundingClientRect();
      for (const element of box.querySelectorAll("input, button, .presence, .day-editor")) {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0) continue;
        if (rect.right > outer.right + 1 || rect.left < outer.left - 1 || rect.top < outer.top - 1) {
          problems.push(box.className + " > " + element.className + " at " + Math.round(rect.left) + ".." + Math.round(rect.right) + " outside " + Math.round(outer.left) + ".." + Math.round(outer.right));
        }
      }
    }
    return problems.slice(0, 5);
  })()`);
}

// TASK-52: on an iPhone the planner's day cards were empty and their content stood outside them.
test("the planner fits a 390px phone in Chromium and WebKit, light and dark", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user"; DELETE FROM menu_days;');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await planFits(page)).toEqual([]);

  const session = await context.storageState();
  const browser = await webkit.launch();
  try {
    for (const colorScheme of ["light", "dark"] as const) {
      const iphone = await browser.newContext({
        ...devices["iPhone 13"],
        baseURL: baseURL ?? "",
        colorScheme,
        storageState: session,
      });
      const phone = await iphone.newPage();
      expect(await planFits(phone), `WebKit, ${colorScheme}`).toEqual([]);
      await iphone.close();
    }
  } finally {
    await browser.close();
  }
});

test("the new recipe button in the header never wraps", async ({ page, context, baseURL }) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/");

  const button = page.getByRole("button", { name: "Nieuw recept" });
  for (const width of [720, 900, 1000, 1040, 1079, 1080, 1200, 1400]) {
    await page.setViewportSize({ width, height: 900 });
    // One line: as tall as the button's own minimum height. Polled, as the header re-renders when
    // the viewport crosses a breakpoint and the button has no box for a moment.
    await expect
      .poll(async () => (await button.boundingBox())?.height ?? Number.POSITIVE_INFINITY, {
        message: `height at ${width}px`,
      })
      .toBeLessThanOrEqual(44);
    await expect(button).toHaveText(width < 1080 ? "Nieuw" : "Nieuw recept", {
      useInnerText: true,
    });
  }
});

// TASK-53: "Plan" on a Vriezer row puts the item on a day and it thaws onto the week.
test("a freezer item is planned from its row and thaws onto the week", async ({
  page,
  context,
  baseURL,
}) => {
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM freezer_items; INSERT INTO freezer_items (name, count, unit) VALUES ('Erwtensoep', 3, 'porties');",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/weekmenu/vriezer");
  const plan = page.getByRole("button", { name: "Plan Erwtensoep" });
  await expect(plan).toBeVisible();
  const box = await plan.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);

  await plan.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Erwtensoep op het menu" });
  await expect(sheet.getByRole("button", { name: "Volgende week" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await sheet.getByRole("button", { name: "Meer porties" }).click();
  await expect(sheet.getByText("2 van 3 porties")).toBeVisible();
  const day = sheet.locator(".add-menu-day:not([disabled])").first();
  await day.click();
  await sheet.getByRole("button", { name: /^Zet op / }).click();

  await expect(page).toHaveURL(/\/weekmenu\?week=/);
  await expect(page.getByText("Erwtensoep").first()).toBeVisible();
  await expect(page.getByText("Nog 1 porties in de vriezer")).toBeVisible();

  await page.goto("/weekmenu/vriezer");
  await expect(page.getByText("gepland 2 van 3")).toBeVisible();
});

test("the day sheet folds up on a phone while you search for a dish", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user"; DELETE FROM menu_days;');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  const openDay = async () => {
    await page.goto("/weekmenu");
    await page
      .locator(".menu-day[aria-current='date']")
      .getByRole("button", { name: /aanpassen$/ })
      .click();
    return page.getByRole("dialog");
  };

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    const sheet = await openDay();
    const title = sheet.getByRole("heading", { level: 2 });
    await expect(title).toBeVisible();

    // "Recept of eigen tekst", or "Nog een gerecht" once the day has a dish.
    const field = sheet.getByRole("combobox");
    await field.click();
    await field.fill("o");
    // Full height, header folded to one line with who eats and the guests.
    await expect(title).toBeHidden();
    await expect(sheet.locator(".search-head")).toContainText("Geen gasten");
    const box = await sheet.boundingBox();
    const height = await page.evaluate<number>(
      "window.visualViewport?.height ?? window.innerHeight",
    );
    expect(Math.round(box?.height ?? 0)).toBe(Math.round(height));
    // The suggestions run to the bottom of the visible area, not past it.
    const list = sheet.getByRole("listbox");
    await expect(list).toBeVisible();
    const listBox = await list.boundingBox();
    expect((listBox?.y ?? 0) + (listBox?.height ?? 0)).toBeLessThanOrEqual(height);
    expect(await list.getByRole("option").count()).toBeGreaterThan(2);

    // Picking lets go of the field and the sheet opens up again.
    await list.getByRole("option").first().click();
    await expect(title).toBeVisible();
    await expect(sheet.locator(".search-head")).toHaveCount(0);

    // Blur does the same.
    await field.click();
    await expect(title).toBeHidden();
    await sheet.locator(".search-head").getByRole("button", { name: "Klaar" }).click();
    await expect(title).toBeVisible();
  }

  // On a wide screen the sheet keeps its layout while typing.
  await page.setViewportSize({ width: 1280, height: 800 });
  const sheet = await openDay();
  await sheet.getByRole("combobox").first().click();
  await expect(sheet.getByRole("heading", { level: 2 })).toBeVisible();
  await expect(sheet.locator(".search-head")).toHaveCount(0);
});

test("editors open on the week menu unless they chose the book; shared links open as they are", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user"; DELETE FROM menu_days;');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate("localStorage.setItem('recepten.start', 'menu')");

    // A bare start opens the week menu, and Back does not bounce back to the book.
    await page.goto("/");
    await expect(page).toHaveURL(/\/weekmenu$/);
    await expect(page.getByRole("heading", { level: 1, name: "Weekmenu" })).toBeVisible();

    // Recepten later in the session stays on the book.
    await page.getByRole("link", { name: "Recepten" }).first().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1, name: /eten we vandaag/ })).toBeAttached();

    // A shared recipe link and a search open as they are.
    await page.goto("/recept/appeltaartje");
    await expect(page).toHaveURL(/\/recept\/appeltaartje$/);
    await page.goto("/?q=appel");
    await expect(page).toHaveURL(/\/\?q=appel$/);

    // Mijn > Weergave: Openen op Receptenboek keeps the start on the book.
    await page.goto("/beheer");
    await page.getByRole("button", { name: "Receptenboek" }).click();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /eten we vandaag/ })).toBeAttached();
    await expect(page).toHaveURL(/\/$/);
  }
});

test("Weergave shows Thema and Openen op as two whole rows", async ({ page, context, baseURL }) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const width of [390, 1280]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/beheer");
      const section = page.locator(".theme-switch");
      const rows = section.locator(".setting-row");
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0).getByText("Thema", { exact: true })).toBeVisible();
      await expect(rows.nth(1).getByText("Openen op", { exact: true })).toBeVisible();

      // Every option shows its whole text, and no two options overlap.
      const boxes = await section.locator(".segment").evaluateAll((buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect();
          return {
            text: button.textContent,
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
            clipped: button.scrollWidth > button.clientWidth + 1,
          };
        }),
      );
      expect(boxes.map((box) => box.text)).toEqual([
        "Licht",
        "Donker",
        "Systeem",
        "Weekmenu",
        "Receptenboek",
      ]);
      expect(
        boxes.filter((box) => box.clipped),
        `${width} ${colorScheme}`,
      ).toEqual([]);
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          const overlap =
            a.left < b.right - 1 &&
            b.left < a.right - 1 &&
            a.top < b.bottom - 1 &&
            b.top < a.bottom - 1;
          expect(overlap, `${a.text} overlaps ${b.text} at ${width} ${colorScheme}`).toBe(false);
        }
      }
      // The two controls sit below each other, each under its own label.
      const [first, second] = [await rows.nth(0).boundingBox(), await rows.nth(1).boundingBox()];
      expect((second?.y ?? 0) >= (first?.y ?? 0) + (first?.height ?? 0)).toBe(true);
    }
  }
});

/** Every visible element in the navigation bar shows its whole text and stays inside the bar. */
async function navFits(page: Page) {
  return page.locator(".sitenav").evaluate((nav) => {
    const bar = nav.getBoundingClientRect();
    return [...nav.querySelectorAll("a, button")]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return (
          el.scrollWidth > el.clientWidth + 1 || box.right > bar.right + 1 || box.left < bar.left
        );
      })
      .map((el) => el.textContent);
  });
}

test("the navigation bar shows where you are on tablets and desktops", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const width of [1024, 1280]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      const nav = page.getByRole("navigation", { name: "Hoofdmenu" });

      await page.goto("/weekmenu");
      await expect(nav.getByRole("link", { name: "Weekmenu", exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(
        nav.getByRole("link", { name: "Receptenboek", exact: true }),
      ).not.toHaveAttribute("aria-current");
      expect(await navFits(page), `weekmenu ${width} ${colorScheme}`).toEqual([]);

      await nav.getByRole("link", { name: "Receptenboek", exact: true }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(nav.getByRole("link", { name: "Receptenboek", exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("button", { name: "Nieuw recept" })).toBeVisible();
      await expect(nav.getByRole("button", { name: "Mijn menu" })).toBeVisible();
      // The book's own bar keeps the search, without a second wordmark or Weekmenu link.
      await expect(page.locator(".overview-top").getByRole("searchbox")).toBeVisible();
      await expect(page.locator(".overview-top .wordmark")).toBeHidden();
      // The bar sits at the top of the page, above the search.
      const navBox = await nav.boundingBox();
      const searchBox = await page.locator(".overview-top").getByRole("searchbox").boundingBox();
      expect(navBox?.y ?? 99).toBeLessThan(10);
      expect((navBox?.y ?? 0) + (navBox?.height ?? 0)).toBeLessThanOrEqual(searchBox?.y ?? 0);
      expect(await navFits(page), `boek ${width} ${colorScheme}`).toEqual([]);
    }
  }

  // Phones keep the tab bar and no navigation bar.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/weekmenu");
  await expect(page.getByRole("navigation", { name: "Hoofdmenu" })).toBeHidden();
  await expect(page.locator(".tabbar")).toBeVisible();
});

test("the initial opens a small menu with Weergave on top", async ({ page, context, baseURL }) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const width of [1024, 1280]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/weekmenu");
      const initial = page.getByRole("button", { name: "Mijn menu" });
      await initial.click();
      const menu = page.getByRole("region", { name: "Mijn" });
      await expect(menu).toBeVisible();
      for (const name of ["Licht", "Donker", "Systeem", "Log uit"]) {
        await expect(menu.getByRole("button", { name })).toBeVisible();
      }
      for (const name of ["Account", "Meldingen", "Beheer"]) {
        await expect(menu.getByRole("link", { name })).toBeVisible();
      }
      await expect(menu.getByRole("link", { name: /^Wat is er nieuw/ })).toHaveAttribute(
        "href",
        "/wat-is-er-nieuw",
      );
      // Fully on screen and nothing cut off.
      const box = await menu.boundingBox();
      expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= width).toBe(true);
      const clipped = await menu.evaluate((el) =>
        [...el.querySelectorAll("a, button, b, small")]
          .filter((item) => item.scrollWidth > item.clientWidth + 1 && item.tagName !== "SMALL")
          .map((item) => item.textContent),
      );
      expect(clipped, `${width} ${colorScheme}`).toEqual([]);

      // Escape closes and puts the focus back on the initial.
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(initial).toBeFocused();

      // Keyboard: Enter opens, Tab reaches the links, a link closes the menu.
      await page.keyboard.press("Enter");
      await expect(menu).toBeVisible();
      await menu.getByRole("link", { name: "Account" }).click();
      await expect(page).toHaveURL(/\/account$/);
      await expect(page.getByRole("region", { name: "Mijn" })).toBeHidden();
    }
  }
});

test("today keeps its outline on every side on the board", async ({ page, context, baseURL }) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const width of [390, 1280]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/weekmenu");
      const today = page.locator(".menu-days .menu-day[aria-current='date']");
      await expect(today).toBeVisible();
      const sides = await today.evaluate((row) => {
        const style = row.ownerDocument.defaultView?.getComputedStyle(row);
        if (!style) return [];
        return ["Top", "Right", "Bottom", "Left"].map((side) => [
          style.getPropertyValue(`border-${side.toLowerCase()}-width`),
          style.getPropertyValue(`border-${side.toLowerCase()}-color`),
        ]);
      });
      const colors = new Set(sides.map(([, color]) => color));
      expect(colors.size, `${width} ${colorScheme}: ${JSON.stringify(sides)}`).toBe(1);
      expect(sides.every(([w]) => Number.parseFloat(w ?? "0") >= 1)).toBe(true);
    }
  }
});

test("lines taken off next week's shopping list stay off and its tabs fit a narrow phone", async ({
  page,
  context,
  baseURL,
}) => {
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + 7);
  const date = monday.toISOString().slice(0, 10);
  sql(
    `DELETE FROM "user"; DELETE FROM menu_days; DELETE FROM shopping_marks;
     INSERT INTO menu_days (date) VALUES ('${date}');
     INSERT INTO menu_dishes (date, position, recipe_id, text)
       SELECT '${date}', 0, id, title FROM recipes WHERE slug = 'linzencurry';`,
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/weekmenu/boodschappen");
  await expect(page.getByText("rode linzen")).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Weekmenu" }).getByRole("link");
  const tops = await tabs.evaluateAll((links) =>
    links.map((link) => Math.round(link.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
  // TASK-108: the last tab keeps the page's padding from the right edge, not just the screen.
  const nav = await page.getByRole("navigation", { name: "Weekmenu" }).boundingBox();
  const last = await tabs.last().boundingBox();
  expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(360 - (nav?.x ?? 0));

  await page.getByRole("button", { name: "Haal rode linzen weg voor deze week" }).click();
  await expect(page.getByRole("button", { name: "1 weggehaald voor deze week" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("button", { name: "1 weggehaald voor deze week" })).toBeVisible();
  await expect(page.getByText("rode linzen")).toHaveCount(0);
});

// TASK-74: on a narrow phone a planned freezer row with a stepper keeps room for its name.
test("freezer rows keep their names readable on a narrow phone", async ({
  page,
  context,
  baseURL,
}) => {
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM freezer_items; INSERT INTO freezer_items (name, count, unit) VALUES ('Erwtensoep', 2, 'zakken'), ('Bladerdeeg', 3, 'plakjes'), ('Vega gehakt', 1, 'zak');",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  // Plan one of each so every row gets a chip or a "gepland" line next to its stepper.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ["Erwtensoep", "Bladerdeeg", "Vega gehakt"]) {
    await page.goto("/weekmenu/vriezer");
    await page.getByRole("button", { name: `Plan ${name}` }).click();
    const sheet = page.getByRole("dialog");
    await sheet.locator(".add-menu-day:not([disabled])").first().click();
    await sheet.getByRole("button", { name: /^Zet op / }).click();
    await expect(page).toHaveURL(/\/weekmenu\?week=/);
  }

  for (const width of [360, 390]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/weekmenu/vriezer");
      for (const name of ["Erwtensoep", "Bladerdeeg", "Vega gehakt"]) {
        const label = page
          .getByRole("button", { name: `Pas ${name} aan` })
          .locator(".list-text > span")
          .first();
        await expect(label).toHaveText(name);
        const fits = await label.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const line = Number.parseFloat(
            el.ownerDocument.defaultView?.getComputedStyle(el).lineHeight ?? "24",
          );
          return {
            whole: el.scrollWidth <= el.clientWidth + 1,
            oneLine: box.height <= (Number.isNaN(line) ? 24 : line) + 2,
            width: box.width,
          };
        });
        expect(fits, `${name} at ${width} ${colorScheme}`).toEqual({
          whole: true,
          oneLine: true,
          width: fits.width,
        });
        expect(fits.width, `${name} at ${width}`).toBeGreaterThan(60);
      }
      // The stepper and Plan stay inside the screen.
      const right = await page
        .locator(".freezer-count, .list-plan")
        .evaluateAll((els) => Math.max(...els.map((el) => el.getBoundingClientRect().right)));
      expect(right).toBeLessThanOrEqual(width);
    }
  }
});

// TASK-76: filling the last open day of a week plays confetti once, never on a reload.
test("filling the last open day of next week plays confetti once", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user"; DELETE FROM menu_days;');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/weekmenu");
  await page.getByRole("button", { name: "Volgende week" }).click();
  await expect(page).toHaveURL(/week=/);
  const week = new URL(page.url()).searchParams.get("week") ?? "";
  const planned = {
    away: [],
    guests: 0,
    dishes: [{ recipe: null, text: "Soep", url: null, source: null }],
  };
  const open = { away: [], guests: 0, dishes: [] };
  // From the page itself, because the API only takes writes from its own origin.
  const status = await page.evaluate(
    async ({ week, days }) =>
      (
        await fetch(`/api/menu/weeks/${week}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ days }),
        })
      ).status,
    { week, days: [planned, planned, planned, planned, planned, planned, open] },
  );
  expect(status).toBe(200);

  const confetti = page.locator("canvas.confetti");
  await page.reload();
  const days = page.locator(".menu-day");
  await expect(days).toHaveCount(7);
  await expect(confetti).toHaveCount(0);

  await days
    .nth(6)
    .getByRole("button", { name: /aanpassen$/ })
    .click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("combobox", { name: "Recept of eigen tekst" }).fill("Restjes");
  await sheet.getByRole("option", { name: /Restjes.*eigen gerecht/ }).click();
  await sheet.getByRole("button", { name: "Bewaar" }).click();
  await expect(confetti).toHaveCount(1);
  await expect(confetti).toHaveCount(0, { timeout: 5_000 });

  // A full week that loads again stays quiet.
  await page.reload();
  await expect(days).toHaveCount(7);
  await page.waitForTimeout(1_000);
  await expect(confetti).toHaveCount(0);
});

// TASK-77: an editor puts the recipes of a chapter in their own order.
test("an editor reorders a chapter by dragging and with the buttons", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/beheer/volgorde?hoofdstuk=dranken");
  const list = page.getByRole("list", { name: "Recepten in Dranken" });
  await expect(list.locator(".order-title")).toHaveText(["Gemberlimonade", "Winterpunch"]);

  // Drag Winterpunch by its handle above Gemberlimonade.
  const handle = page.locator('[aria-label="Sleep Winterpunch"]');
  const target = await list.locator("li").first().boundingBox();
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move((target?.x ?? 0) + 20, (target?.y ?? 0) + 5, { steps: 8 });
  await page.mouse.up();
  await expect(list.locator(".order-title")).toHaveText(["Winterpunch", "Gemberlimonade"]);
  await page.getByRole("button", { name: "Bewaar volgorde" }).click();
  await expect(page.getByText("Volgorde bewaard.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("list", { name: "Dranken" }).locator(".card-title")).toHaveText([
    "Winterpunch",
    "Gemberlimonade",
  ]);

  // Dragging down: Tomatenpasta past the middle of Kip lands between Kip and Linzencurry.
  await page.goto("/beheer/volgorde?hoofdstuk=hoofdgerechten");
  const main = page.getByRole("list", { name: "Recepten in Hoofdgerechten" });
  const kip = await main.locator("li").nth(1).boundingBox();
  await page.locator('[aria-label="Sleep Tomatenpasta met basilicum"]').hover();
  await page.mouse.down();
  await page.mouse.move((kip?.x ?? 0) + 20, (kip?.y ?? 0) + (kip?.height ?? 0) * 0.75, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(main.locator(".order-title")).toHaveText([
    "Kip uit de oven",
    "Tomatenpasta met basilicum",
    "Linzencurry",
  ]);
  await page.getByRole("button", { name: "Herstel" }).click();

  // Back to the book's order with the keyboard, so other tests see the fixtures as they were.
  await page.goto("/beheer/volgorde?hoofdstuk=dranken");
  await page.getByRole("button", { name: "Gemberlimonade omhoog" }).focus();
  await page.keyboard.press("Enter");
  await expect(list.locator(".order-title")).toHaveText(["Gemberlimonade", "Winterpunch"]);
  await page.getByRole("button", { name: "Bewaar volgorde" }).click();
  await expect(page.getByText("Volgorde bewaard.")).toBeVisible();
});

// TASK-78: "Verras me" in Inspiratie rolls a recipe, idea or easy dish and puts it on the menu.
test("Verras me rolls something to put on the menu", async ({ page, context, baseURL }) => {
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM menu_ideas; INSERT INTO menu_ideas (kind, text) VALUES ('easy', 'Hamburgers');",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const [width, colorScheme, reducedMotion] of [
    [390, "light", "no-preference"],
    [390, "dark", "reduce"],
    [1280, "dark", "no-preference"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme, reducedMotion });
    await page.goto("/weekmenu/inspiratie");
    const card = page.getByRole("region", { name: "Verras me" });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Rol" }).click();

    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Zet op het weekmenu" })).toBeVisible({
      timeout: reducedMotion === "reduce" ? 500 : 3000,
    });
    await expect(sheet.getByText(/^Uit \d+ gerechten?/)).toBeVisible();
    const name = (await sheet.getByRole("heading", { level: 2 }).textContent()) ?? "";
    // Bekijk recept only for a recipe.
    const isRecipe = (await sheet.getByRole("link", { name: "Bekijk recept" }).count()) === 1;
    expect(isRecipe || name === "Hamburgers").toBe(true);

    // Nog eens rolls again in the same sheet.
    await sheet.getByRole("button", { name: "Nog eens" }).click();
    await expect(sheet.getByRole("heading", { level: 2 })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  }

  // Putting the result on the menu adds it to the chosen day.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/weekmenu/inspiratie");
  await page
    .getByRole("region", { name: "Verras me" })
    .getByRole("button", { name: "Rol" })
    .click();
  const sheet = page.getByRole("dialog");
  const name = (await sheet.getByRole("heading", { level: 2 }).textContent()) ?? "";
  await sheet.getByRole("button", { name: "Zet op het weekmenu" }).click();
  const plan = page.getByRole("dialog");
  await plan.locator(".add-menu-day:not([disabled])").first().click();
  await plan.getByRole("button", { name: /^Zet op / }).click();
  await expect(page).toHaveURL(/\/weekmenu\?week=/);
  await expect(page.locator(".menu-days").getByText(name, { exact: true }).first()).toBeVisible();
});

// TASK-79: "Verras me" rolls a meal by default, or a dessert or a drink; sauces never come up.
test("Verras me rolls per moment and never a sauce", async ({ page, context, baseURL }) => {
  test.setTimeout(90_000);
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM menu_ideas; INSERT INTO menu_ideas (kind, text) VALUES ('easy', 'Hamburgers');",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  const notMeals = ["Kruidenyoghurtsaus", "Appeltaartje", "Gemberlimonade", "Winterpunch"];
  for (const [width, colorScheme] of [
    [390, "light"],
    [1280, "dark"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/weekmenu/inspiratie");
    const card = page.getByRole("region", { name: "Verras me" });
    const sheet = page.getByRole("dialog");
    const heading = sheet.getByRole("heading", { level: 2 });
    await expect(card.getByRole("button", { name: "Maaltijd" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await card.getByRole("button", { name: "Rol" }).click();
    await expect(sheet.getByText("Uit 5 gerechten", { exact: false })).toBeVisible();
    for (let roll = 0; roll < 6; roll++) {
      expect(notMeals).not.toContain(await heading.textContent());
      await sheet.getByRole("button", { name: "Nog eens" }).click();
    }
    await page.keyboard.press("Escape");

    await card.getByRole("button", { name: "Toetje" }).click();
    await card.getByRole("button", { name: "Rol" }).click();
    await expect(heading).toHaveText("Appeltaartje");
    await expect(sheet.getByText("al een tijd niet gegeten", { exact: false })).toBeVisible();
    await expect(sheet.getByText(/nog nooit/)).toHaveCount(0);
    await expect(sheet.getByText("Uit 1 toetje ·", { exact: false })).toBeVisible();
    await page.keyboard.press("Escape");

    await card.getByRole("button", { name: "Drankje" }).click();
    await card.getByRole("button", { name: "Rol" }).click();
    await expect(heading).toHaveText(/^(Gemberlimonade|Winterpunch)$/);
    await expect(sheet.getByText("Uit 2 drankjes", { exact: false })).toBeVisible();
    // TASK-80: a drink is drunk, not eaten.
    await expect(sheet.getByText("al een tijd niet gedronken", { exact: false })).toBeVisible();
    await expect(
      sheet.getByText("niet gedronken in de laatste 3 weken", { exact: false }),
    ).toBeVisible();
    await expect(card.getByText("Al even niet gedronken")).toBeVisible();
    await page.keyboard.press("Escape");

    // The choice is not remembered: a new visit starts at Maaltijd.
    await page.reload();
    await expect(card.getByRole("button", { name: "Maaltijd" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }

  // Closing the sheet while it rolls again keeps it closed.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/weekmenu/inspiratie");
  await page
    .getByRole("region", { name: "Verras me" })
    .getByRole("button", { name: "Rol" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Nog eens" }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1_000);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // A moment without recipes says so and offers to close.
  sql("UPDATE chapters SET moment = 'maaltijd' WHERE slug = 'desserts';");
  try {
    await page.goto("/weekmenu/inspiratie");
    const card = page.getByRole("region", { name: "Verras me" });
    await card.getByRole("button", { name: "Toetje" }).click();
    await card.getByRole("button", { name: "Rol" }).click();
    const sheet = page.getByRole("dialog");
    await expect(
      sheet.getByRole("heading", { name: "Nog geen toetjes in het boek" }),
    ).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Zet op het weekmenu" })).toHaveCount(0);
    await sheet.getByRole("button", { name: "Sluiten" }).click();
    await expect(sheet).toBeHidden();
  } finally {
    sql("UPDATE chapters SET moment = 'toetje' WHERE slug = 'desserts';");
  }
});

// TASK-80: the greeting in the book follows the moment of the chosen chapter.
test("the book greeting asks what we drink in Dranken", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?hoofdstuk=dranken");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/wat drinken we vandaag\?$/i);
    await page.goto("/?hoofdstuk=desserts");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/wat snoepen we vandaag\?$/i);
    await page.goto("/?hoofdstuk=sauzen");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/wat eten we vandaag\?$/i);
  }
});

// TASK-81: editors keep a log of comments on a recipe; visitors never see it.
test("an editor writes a comment on a recipe that only editors see", async ({
  page,
  context,
  baseURL,
  browser,
}) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/recept/linzencurry");
  const comments = page.getByRole("region", { name: "Opmerkingen" });
  await comments.getByRole("button", { name: "Heerlijk" }).click();
  await comments.getByLabel("Opmerking").fill("Lekker met extra limoen.");
  await comments.getByRole("button", { name: "Voeg toe" }).click();
  await expect(comments.getByRole("listitem")).toHaveCount(1);
  await expect(comments.getByRole("listitem")).toContainText("Lekker met extra limoen.");
  await expect(comments.getByRole("listitem")).toContainText("😋");

  // TASK-84: one's own comment opens in place with the keyboard and saves.
  await comments.getByRole("button", { name: "Bewerk opmerking" }).click();
  const edit = comments.getByRole("listitem").getByLabel("Opmerking");
  await expect(edit).toBeFocused();
  await edit.fill("Lekker met extra limoen en koriander.");
  await comments.getByRole("listitem").getByRole("button", { name: "Bewaar" }).click();
  await expect(comments.getByRole("listitem")).toContainText(
    "Lekker met extra limoen en koriander.",
  );

  // Where a tap on the comment notification lands; low enough that the comments start below it.
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("/recept/linzencurry#opmerkingen");
  await expect(comments.getByRole("listitem")).toHaveCount(1);
  await expect(comments).toBeInViewport();

  const visitor = await browser.newPage();
  await visitor.goto(`${baseURL}/recept/linzencurry`);
  await expect(visitor.getByRole("heading", { level: 1, name: "Linzencurry" })).toBeVisible();
  await expect(visitor.getByRole("region", { name: "Opmerkingen" })).toHaveCount(0);
  expect(
    await (await visitor.request.get(`${baseURL}/api/recipes/linzencurry`)).text(),
  ).not.toContain("extra limoen");
  await visitor.close();

  await comments.getByRole("button", { name: "Verwijder opmerking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Verwijder" }).click();
  await expect(comments.getByRole("listitem")).toHaveCount(0);
});

// TASK-85 (B): an idea or easy dish goes on a day straight from its row.
test("an idea is planned from its row in Inspiratie", async ({ page, context, baseURL }) => {
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM menu_ideas; INSERT INTO menu_ideas (kind, text) VALUES ('idea', 'Pho'), ('easy', 'Hamburgers');",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const [width, colorScheme] of [
    [390, "light"],
    [1280, "dark"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme });
    await page.goto("/weekmenu/inspiratie");
    const plan = page.getByRole("button", { name: "Plan Hamburgers" });
    await expect(plan).toBeVisible();
    const box = await plan.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/weekmenu/inspiratie");
  await page.getByRole("button", { name: "Plan Pho" }).click();
  const sheet = page.getByRole("dialog", { name: "Pho op het menu" });
  await sheet.locator(".add-menu-day:not([disabled])").first().click();
  await sheet.getByRole("button", { name: /^Zet op / }).click();
  await expect(page).toHaveURL(/\/weekmenu\?week=/);
  await expect(page.locator(".menu-days").getByText("Pho", { exact: true })).toBeVisible();

  // Back in Inspiratie the idea shows its day instead of Plan; the easy dish keeps Plan.
  await page.goto("/weekmenu/inspiratie");
  await expect(
    page.locator(".list-row", { hasText: "Pho" }).locator(".planned-chip"),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Plan Pho" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Plan Hamburgers" })).toBeVisible();
});

test("an editor puts a recipe on Ideetjes for later and opens it from there", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  sql("DELETE FROM menu_ideas;");
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/recept/linzencurry");
  await page.getByRole("button", { name: "Voor later" }).click();
  await expect(page.getByRole("button", { name: "In ideetjes" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.goto("/weekmenu/inspiratie");
  const ideas = page.getByRole("region", { name: "Ideetjes" });
  await expect(ideas.getByRole("listitem")).toContainText(["LinzencurryRecept · Hoofdgerechten"]);
  await ideas.getByRole("link", { name: "Linzencurry" }).click();
  await expect(page).toHaveURL(/\/recept\/linzencurry$/);

  await page.getByRole("button", { name: "In ideetjes" }).click();
  await expect(page.getByRole("button", { name: "Voor later" })).toBeVisible();
});

// TASK-85 (A): Blader in the day sheet picks from recipes, Vriezer and Ideetjes, dice included.
test("Blader puts recipes, freezer and dice picks on a day", async ({ page, context, baseURL }) => {
  test.setTimeout(90_000);
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM menu_ideas; DELETE FROM freezer_items; INSERT INTO freezer_items (name, count, unit) VALUES ('Erwtensoep', 2, 'porties'); INSERT INTO menu_ideas (kind, text) VALUES ('easy', 'Hamburgers');",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const [width, colorScheme, reducedMotion, day] of [
    [390, "light", "reduce", 3],
    [1280, "dark", "no-preference", 4],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme, reducedMotion });
    await page.goto("/weekmenu");
    await page
      .getByRole("button", { name: / aanpassen$/ })
      .nth(day)
      .click();
    await page.getByRole("button", { name: "Blader" }).click();
    const browse = page.getByRole("dialog", { name: "Blader" });
    await expect(browse).toBeVisible();
    // Fits the screen.
    const box = await browse.boundingBox();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= width).toBe(true);

    await browse.getByRole("button", { name: "Voeg Linzencurry toe" }).click();
    await browse.getByRole("button", { name: "Vriezer" }).click();
    await browse.getByRole("button", { name: "Voeg Erwtensoep toe" }).click();
    await browse.getByRole("button", { name: "Recepten" }).click();
    await browse.getByRole("button", { name: "Drankje" }).click();
    await browse.getByRole("button", { name: "Verras me" }).click();
    await expect(browse.getByText(/^(Gemberlimonade|Winterpunch) erbij$/)).toBeVisible();
    await browse.getByRole("button", { name: "Klaar · 3 erbij" }).click();

    const sheet = page
      .getByRole("dialog")
      .filter({ has: page.getByRole("button", { name: "Bewaar" }) });
    await sheet.getByRole("button", { name: "Bewaar" }).click();
    await expect(sheet).toBeHidden();
    const row = page.locator(".menu-day").nth(day);
    await expect(row).toContainText("Linzencurry");
    await expect(row).toContainText("Erwtensoep");
    await expect(row).toContainText(/Gemberlimonade|Winterpunch/);
  }
});

// A recipe for later comes off Ideetjes from its row, with a way back.
test("a recipe for later is taken off Ideetjes from its row", async ({
  page,
  context,
  baseURL,
}) => {
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; DELETE FROM menu_ideas; INSERT INTO menu_ideas (kind, text, recipe_id, recipe_slug) SELECT 'idea', title, id, slug FROM recipes WHERE slug = 'linzencurry';",
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const [width, colorScheme] of [
    [360, "light"],
    [1280, "dark"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme });
    await page.goto("/weekmenu/inspiratie");
    const remove = page.getByRole("button", { name: "Haal Linzencurry van de lijst" });
    await expect(remove).toBeVisible();
    const box = await remove.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);

    // Undo keeps it.
    await remove.click();
    await expect(page.getByRole("link", { name: "Linzencurry" })).toHaveCount(0);
    await page.getByRole("button", { name: "Ongedaan maken" }).click();
    await expect(page.getByRole("link", { name: "Linzencurry" })).toBeVisible();
  }

  // Without undo it is gone, also after a reload.
  await page.getByRole("button", { name: "Haal Linzencurry van de lijst" }).click();
  await expect(page.getByRole("status")).toBeHidden({ timeout: 6_000 });
  await page.reload();
  await expect(page.getByRole("region", { name: "Ideetjes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Linzencurry" })).toHaveCount(0);
});

// TASK-89 polish: the link card shows reading, a reason with a next step, and marks rows to check.
test("a recipe from a link shows its progress, problems and rows to check", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  // The server's fetch never leaves the machine in tests; the answers are stand-ins.
  let answer: "draft" | "blocked" = "blocked";
  await page.route("**/api/edit/import/link", async (route) => {
    await new Promise((done) => setTimeout(done, 600));
    if (answer === "blocked") {
      return route.fulfill({ status: 400, json: { error: "Deze site laat zich niet uitlezen." } });
    }
    return route.fulfill({
      json: {
        title: "Bonenstoof",
        servings: { min: 4, max: null },
        servingsUnclear: false,
        ingredients: [
          {
            amount: { min: 2, max: null },
            unit: "cups",
            name: "bloem",
            note: null,
            check: "2 cups flour",
          },
        ],
        steps: ["Kook de bonen."],
        sourceUrl: "https://www.recepten.example.test/stoof",
      },
    });
  });

  for (const [width, colorScheme] of [
    [390, "light"],
    [1280, "dark"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/nieuw");
    const card = page.locator(".import-link");
    const field = page.getByLabel("Van een link");
    await field.fill("https://www.example.test/blog");
    answer = "blocked";
    await page.getByRole("button", { name: "Haal op" }).click();
    await expect(card.getByRole("status")).toHaveText(/^Recept lezen en in het Nederlands zetten/);
    await expect(card.getByRole("alert")).toHaveText(
      "Deze site laat zich niet uitlezen. Typ het recept zelf over in het formulier.",
    );
    // The button stays on the screen.
    const box = await page.getByRole("button", { name: "Haal op" }).boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);

    answer = "draft";
    await field.fill("https://www.recepten.example.test/stoof");
    await page.getByRole("button", { name: "Haal op" }).click();
    await expect(card.getByRole("status")).toHaveText(
      "Overgenomen van recepten.example.test. Kijk 1 gemarkeerd punt na en bewaar het zelf.",
    );
    await expect(page.getByText("Controleer de eenheid. Op de pagina: 2 cups flour")).toBeVisible();
  }
});

// TASK-90 polish: "Koppel aan recept" looks like the linked row: icon centred on the text with
// the same gap, no underline, a whole tap target.
test("Koppel aan recept lines up like the linked row", async ({ page, context, baseURL }) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const [width, colorScheme] of [
    [390, "dark"],
    [1280, "light"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme });
    await page.goto("/recept/linzencurry/bewerken");
    const add = page.getByRole("button", { name: "Koppel ingrediënt 1 aan een recept" });
    await expect(add).toBeVisible();
    const look = await add.evaluate((button) => {
      const view = button.ownerDocument.defaultView;
      const icon = button.querySelector("svg");
      const text = button.querySelector("span");
      if (!view || !icon || !text) return null;
      const box = button.getBoundingClientRect();
      const i = icon.getBoundingClientRect();
      const t = text.getBoundingClientRect();
      return {
        underline: view.getComputedStyle(button).textDecorationLine,
        height: box.height,
        gap: t.left - i.right,
        offset: Math.abs(i.top + i.height / 2 - (t.top + t.height / 2)),
      };
    });
    expect(look, `${width} ${colorScheme}`).not.toBeNull();
    expect(look?.underline).toBe("none");
    expect(look?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(look?.gap ?? 0).toBeCloseTo(6, 0);
    expect(look?.offset ?? 99).toBeLessThanOrEqual(1);
  }
});

// TASK-91: back on a recipe goes to where you came from, or to the list for a link opened directly.
test("back on a recipe returns to where you came from", async ({ page, context, baseURL }) => {
  sql(
    "DELETE FROM \"user\"; DELETE FROM menu_days; UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'kruidenyoghurtsaus'), recipe_slug = 'kruidenyoghurtsaus' WHERE name = 'yoghurt' AND group_id IN (SELECT g.id FROM ingredient_groups g JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = 'linzencurry');",
  );
  try {
    await addAuthenticator(context, page);
    await page.goto(createInvite("editor@example.test", baseURL ?? ""));
    await page.getByRole("button", { name: "Maak passkey" }).click();
    await expect(page).toHaveURL(/\/account$/);

    // The round back button is for phones; from 720 px the top bar takes over.
    for (const [width, colorScheme] of [
      [390, "light"],
      [360, "dark"],
    ] as const) {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme });

      // Recipe, its linked recipe, back.
      await page.goto("/recept/linzencurry");
      await page.getByRole("link", { name: "yoghurt", exact: true }).click();
      await expect(page).toHaveURL(/\/recept\/kruidenyoghurtsaus$/);
      await page.getByRole("link", { name: "Terug" }).click();
      await expect(page).toHaveURL(/\/recept\/linzencurry$/);

      // Opened directly: back goes to the list.
      await page.goto("/recept/kruidenyoghurtsaus");
      await page.getByRole("link", { name: "Terug" }).click();
      await expect(page).toHaveURL(/\/$/);
    }

    // From the week menu to a recipe and back, at the same place on the page.
    await page.setViewportSize({ width: 390, height: 500 });
    // A Sunday: today's row is the last, low on the page, where the restore was off before (TASK-66).
    await page.clock.setFixedTime(new Date("2027-01-03T12:00:00"));
    const week = await page.evaluate(() => {
      const date = new Date();
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    });
    sql(
      `INSERT INTO menu_days (date, away, guests) VALUES ('${week}', '[]', 0); INSERT INTO menu_dishes (date, position, recipe_id, text) SELECT '${week}', 0, id, title FROM recipes WHERE slug = 'linzencurry';`,
    );
    await page.goto("/weekmenu");
    const dish = page.getByRole("link", { name: "Linzencurry" }).first();
    await dish.scrollIntoViewIfNeeded();
    // The position at the moment of the click: later in the week today's row can sit under the fixed
    // tab bar, and the click then scrolls the page once more before it lands (TASK-66).
    await page.evaluate(
      "document.addEventListener('click', () => { window.clickedAt = window.scrollY; }, { capture: true, once: true })",
    );
    await dish.click();
    const top = await page.evaluate<number>("window.clickedAt");
    await expect(page).toHaveURL(/\/recept\/linzencurry/);
    await page.getByRole("link", { name: "Terug" }).click();
    await expect(page).toHaveURL(/\/weekmenu$/);
    await expect.poll(() => page.evaluate<number>("window.scrollY")).toBe(top);
  } finally {
    sql(
      "UPDATE ingredients SET recipe_id = NULL, recipe_slug = NULL WHERE recipe_slug = 'kruidenyoghurtsaus';",
    );
  }
});

// TASK-93: ticking off stays on the phone through a reload; on a computer Even checken sits on
// the right of the list.
test("the shopping list ticks off per phone and puts Even checken beside the list on a computer", async ({
  page,
  context,
  baseURL,
}) => {
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + 7);
  const date = monday.toISOString().slice(0, 10);
  sql(
    `DELETE FROM "user"; DELETE FROM menu_days; DELETE FROM shopping_marks;
     INSERT OR IGNORE INTO shopping_pantry (key) VALUES ('kokosmelk');
     INSERT INTO menu_days (date) VALUES ('${date}');
     INSERT INTO menu_dishes (date, position, recipe_id, text)
       SELECT '${date}', 0, id, title FROM recipes WHERE slug = 'linzencurry';`,
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/weekmenu/boodschappen");
  const tick = page.getByRole("button", { name: "Vink rode linzen af" });
  await tick.click();
  await expect(tick).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: "Vink rode linzen af" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const width = await page.evaluate<number>("document.documentElement.scrollWidth");
  expect(width).toBeLessThanOrEqual(390);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  const list = await page.locator(".shopping-groups").boundingBox();
  const check = await page.getByRole("region", { name: "Even checken" }).boundingBox();
  expect(check?.x ?? 0).toBeGreaterThan((list?.x ?? 0) + (list?.width ?? 0));
  sql("DELETE FROM shopping_pantry WHERE key = 'kokosmelk';");
});

// The add button of the fixed groceries in Mijn stays on one line on a narrow phone.
test("the add button of the fixed groceries never wraps", async ({ page, context, baseURL }) => {
  sql('DELETE FROM "user";');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/beheer/boodschappen");
  const button = page.getByRole("button", { name: "Voeg toe" });
  await expect(button).toBeVisible();
  // Safari keeps an input wider than Chromium does, so the layout is checked by its rules too:
  // the button keeps its width and its text on one line, the name field gives way.
  const rules = await page.evaluate<string[]>(`(() => {
    const button = getComputedStyle(document.querySelector(".fixed-add button"));
    const name = getComputedStyle(document.querySelector(".fixed-add .input:not(.fixed-count)"));
    return [button.whiteSpace, button.flexShrink, name.minWidth, name.flexGrow];
  })()`);
  expect(rules).toEqual(["nowrap", "0", "0px", "1"]);
  const box = await button.boundingBox();
  const field = await page.getByRole("textbox", { name: "Nieuwe vaste boodschap" }).boundingBox();
  expect(box?.height).toBe(field?.height);
  const width = await page.evaluate<number>("document.documentElement.scrollWidth");
  expect(width).toBeLessThanOrEqual(360);
});

// Dirk's screenshot: the name field was the narrowest and cut 'sinaasappels' off.
test("the fixed grocery form and rows fit without cutting or overlap", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user"; DELETE FROM shopping_fixed;');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/beheer/boodschappen");
  await page.evaluate(`(async () => {
    for (const item of [
      { name: "eieren", count: 6, unit: "stuk" },
      { name: "haverdrink", count: 2, unit: "pak" },
      { name: "verse jus d'orange van de markt", count: null },
    ]) {
      await fetch("/api/menu/shopping/fixed", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(item),
      });
    }
  })()`);

  for (const width of [360, 390, 1280]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/beheer/boodschappen");
      const fixed = page.getByRole("region", { name: "Vaste boodschappen" });
      await expect(fixed.getByRole("button", { name: "Wijzig haverdrink" })).toHaveText(
        "2 pakken haverdrink",
      );
      await expect(fixed.getByRole("button", { name: "Wijzig eieren" })).toHaveText("6 eieren");
      await page.getByRole("textbox", { name: "Aantal" }).fill("12");
      await page.getByRole("combobox", { name: "Eenheid" }).selectOption("pak");
      await page.getByRole("textbox", { name: "Nieuwe vaste boodschap" }).fill("sinaasappels");

      const problems = await page.evaluate<string[]>(`(() => {
        const out = [];
        const form = document.querySelector(".fixed-add");
        const box = form.getBoundingClientRect();
        const parts = [...form.children].map((el) => [el, el.getBoundingClientRect()]);
        for (const [el, r] of parts) {
          const label = el.getAttribute("aria-label") || el.textContent.trim();
          if (r.left < box.left - 1 || r.right > box.right + 1) out.push(label + " outside the form");
          if (el.tagName === "INPUT" && el.scrollWidth > el.clientWidth + 1) out.push(label + " cut off");
        }
        for (let i = 0; i < parts.length; i++) {
          for (let j = i + 1; j < parts.length; j++) {
            const a = parts[i][1], b = parts[j][1];
            const overlap = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
            if (overlap) out.push("overlap " + i + "/" + j);
          }
        }
        const name = form.querySelector(".fixed-name").getBoundingClientRect().width;
        for (const [el, r] of parts) {
          if (el.classList.contains("fixed-count") || el.classList.contains("fixed-unit")) {
            if (r.width >= name) out.push((el.getAttribute("aria-label")) + " wider than the name");
          }
        }
        for (const row of document.querySelectorAll(".fixed-open")) {
          if (row.scrollWidth > row.clientWidth + 1) out.push(row.textContent + " cut off");
        }
        if (document.documentElement.scrollWidth > window.innerWidth) out.push("page wider than the screen");
        return out;
      })()`);
      expect(problems, `${width} ${colorScheme}`).toEqual([]);
    }
  }
});

// TASK-104: between the phone and the wide layout the Naar Picnic button covered the list.
test("the Naar Picnic button never covers the shopping list at 1000 px", async ({
  page,
  context,
  baseURL,
}) => {
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + 7);
  const date = monday.toISOString().slice(0, 10);
  sql(
    `DELETE FROM "user"; DELETE FROM menu_days; DELETE FROM shopping_marks;
     INSERT OR IGNORE INTO shopping_pantry (key) VALUES ('kokosmelk');
     INSERT INTO menu_days (date) VALUES ('${date}');
     INSERT INTO menu_dishes (date, position, recipe_id, text)
       SELECT '${date}', 0, id, title FROM recipes WHERE slug = 'linzencurry';`,
  );
  const status = {
    enabled: true,
    state: "linked",
    email: "huis@example.test",
    linkedBy: "Mira",
    linkedAt: "2026-12-31T17:30:00Z",
  };
  await page.route("**/api/menu/picnic", (route) => route.fulfill({ json: status }));
  try {
    await addAuthenticator(context, page);
    await page.goto(createInvite("editor@example.test", baseURL ?? ""));
    await page.getByRole("button", { name: "Maak passkey" }).click();
    await expect(page).toHaveURL(/\/account$/);

    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width: 1000, height: 700 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/weekmenu/boodschappen");
      const button = page.getByRole("button", { name: /^Naar Picnic/ });
      await expect(button).toBeVisible();
      // Scrolled to the end, nothing of the list may lie under the button.
      await page.evaluate<void>("window.scrollTo(0, document.documentElement.scrollHeight)");
      const covered = await page.evaluate<string[]>(`(() => {
        const bar = document.querySelector(".shopping-picnic").getBoundingClientRect();
        return [...document.querySelectorAll(".shopping-line, .shopping-check p, .shopping-check .chip")]
          .filter((element) => {
            const box = element.getBoundingClientRect();
            return box.bottom > bar.top + 1 && box.top < bar.bottom - 1 && box.right > bar.left && box.left < bar.right;
          })
          .map((element) => element.textContent.trim().slice(0, 30));
      })()`);
      expect(covered, colorScheme).toEqual([]);
    }
  } finally {
    sql("DELETE FROM shopping_pantry WHERE key = 'kokosmelk';");
  }
});

// Dirk (1 Jan): at desktop widths the product text ran over the ingredient's name. Nothing in a
// shopping line may overlap, at any width, with long names and a product on every line.
test("a shopping line never lets its name and its product overlap", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  const choice = (key: string, name: string, quantity: string) => ({
    key,
    productId: `s-${key}`,
    name,
    brand: null,
    quantity,
    chosenAt: "",
    chosenBy: "Mira",
    products: [{ id: `s-${key}`, name, brand: null, quantity, count: null }],
  });
  const row = (
    key: string,
    name: string,
    amount: number,
    unit: string | null,
    product: string,
  ) => ({
    key,
    name,
    amount: { min: amount, max: null },
    unit,
    recipes: [{ slug: "c", title: "Chili sin carne met zoete aardappel" }],
    fixed: false,
    pantry: false,
    removed: false,
    category: "pantry",
    product: choice(name, product, "400 gram"),
    inCart: false,
    cart: null,
    links: [],
    needs: [],
    weekCount: null,
    fixedCount: null,
  });
  await page.route("**/api/menu/picnic", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        state: "linked",
        email: "x",
        linkedBy: "Mira",
        linkedAt: "2026-12-31T17:30:00Z",
      },
    }),
  );
  await page.route("**/api/menu/picnic/products/images", (route) =>
    route.fulfill({ json: { found: 0, left: 0 } }),
  );
  await page.route(/\/api\/menu\/shopping\/\d{4}-W\d\d$/, (route) =>
    route.fulfill({
      json: {
        week: "x",
        check: [],
        lines: [
          row(
            "n:k|blik",
            "kidneybonen",
            2,
            "blik",
            "Picnic kidneybonen in water voordeelverpakking",
          ),
          row("n:t|g", "tomatenpuree", 70, "g", "Picnic tomatenpuree dubbel geconcentreerd"),
          row("n:y|g", "Griekse yoghurt", 250, "g", "Arla Griekse yoghurt 10% vet volle smaak"),
        ],
      },
    }),
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  for (const width of [390, 1000, 1280, 1440, 1600]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/weekmenu/boodschappen");
      await expect(page.getByRole("button", { name: "Meer over kidneybonen" })).toBeVisible();
      const overlaps = await page.evaluate<string[]>(`(() => {
        const parts = (line) => [...line.querySelectorAll(".shopping-main, .shopping-product, .shopping-thumbs, .shopping-remove")]
          .filter((element) => element.getBoundingClientRect().width > 0);
        const found = [];
        for (const line of document.querySelectorAll(".shopping-line")) {
          const boxes = parts(line).map((element) => [element.className, element.getBoundingClientRect()]);
          for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
            const [na, ra] = boxes[a]; const [nb, rb] = boxes[b];
            if (ra.left < rb.right - 1 && rb.left < ra.right - 1 && ra.top < rb.bottom - 1 && rb.top < ra.bottom - 1)
              found.push(line.textContent.slice(0, 20) + ": " + na + " / " + nb);
          }
          // Text may not spill out of its own box either.
          for (const text of line.querySelectorAll(".shopping-main > *, .shopping-product > *"))
            if (text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).textOverflow !== "ellipsis")
              found.push(line.textContent.slice(0, 20) + ": spills " + text.className);
        }
        return found;
      })()`);
      expect(overlaps, `${width} ${colorScheme}`).toEqual([]);
    }
  }
});

// When a line's sources do not fit, later ones fold into "+1" instead of a name of one letter.
test("a shopping line folds the sources that do not fit into a count", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user";');
  const line = (key: string, name: string, recipes: unknown[]) => ({
    key,
    name,
    amount: { min: 2, max: null },
    unit: null,
    recipes,
    fixed: false,
    pantry: false,
    removed: false,
    category: "produce",
    product: null,
    inCart: false,
    cart: null,
    links: [],
    needs: [],
    weekCount: null,
    fixedCount: null,
  });
  const chili = { slug: "c", title: "Chili sin carne met zoete aardappel", servings: 2 };
  const gyros = { slug: "g", title: "Gyros", via: { slug: "t", title: "Tzatziki" }, servings: 3 };
  await page.route("**/api/menu/picnic", (route) => route.fulfill({ json: { enabled: false } }));
  await page.route(/\/api\/menu\/shopping\/\d{4}-W\d\d$/, (route) =>
    route.fulfill({
      json: { week: "x", check: [], lines: [line("n:u|", "rode ui", [chili, gyros])] },
    }),
  );
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  const from = page.locator(".shopping-from");
  // A source after the first is whole or folded away, at any width.
  const cut = () =>
    from.evaluate((box) =>
      [...box.querySelectorAll(".shopping-source + .shopping-source .shopping-dish")].some(
        (dish) => dish.scrollWidth > dish.clientWidth + 1,
      ),
    );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/weekmenu/boodschappen");
  await expect(from.getByText("+1")).toBeVisible();
  await expect(from.getByText("voor Gyros")).toHaveCount(0);
  await expect(from).toHaveAttribute(
    "title",
    "voor Chili sin carne met zoete aardappel (2 p) · voor Gyros (3 p) › Tzatziki",
  );
  for (const width of [360, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(100);
    expect(await cut(), `${width}`).toBe(false);
  }
  await expect(from.getByText("voor Gyros")).toBeVisible();
  await expect(from.getByText("+1")).toHaveCount(0);
});

// TASK-119: Vorige closes the open sheet first, one layer at a time, and leaves no extra step.
test("Vorige closes an open sheet, nested ones one at a time, and leaves no extra step", async ({
  page,
  context,
  baseURL,
}) => {
  sql('DELETE FROM "user"; DELETE FROM menu_days;');
  await addAuthenticator(context, page);
  await page.goto(createInvite("editor@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.getByRole("link", { name: "Weekmenu" }).first().click();
  await expect(page).toHaveURL(/\/weekmenu$/);
  const edit = page.getByRole("button", { name: / aanpassen$/ }).first();
  const day = page
    .getByRole("dialog")
    .filter({ has: page.getByRole("button", { name: "Bewaar" }) });
  const browse = page.getByRole("dialog", { name: "Blader" });

  // An open sheet closes, and the page stays.
  await edit.click();
  await expect(day).toBeVisible();
  await page.goBack();
  await expect(day).toHaveCount(0);
  await expect(page).toHaveURL(/\/weekmenu$/);

  // Nested: Blader first, then the day sheet.
  await edit.click();
  await page.getByRole("button", { name: "Blader" }).click();
  await expect(browse).toBeVisible();
  await page.goBack();
  await expect(browse).toHaveCount(0);
  await expect(day).toBeVisible();
  await page.goBack();
  await expect(day).toHaveCount(0);
  await expect(page).toHaveURL(/\/weekmenu$/);

  // Closed with Annuleer: one Vorige leads to the page before, not to a step in between.
  await edit.click();
  await day.getByRole("button", { name: "Annuleer" }).click();
  await expect(day).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/account$/);

  // After a reload with a sheet open there is no step left behind either.
  await page.goForward();
  await expect(page).toHaveURL(/\/weekmenu$/);
  await edit.click();
  await expect(day).toBeVisible();
  await page.reload();
  await expect(edit).toBeVisible();
  await expect(day).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/account$/);
});
