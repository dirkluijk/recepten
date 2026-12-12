import { expect, type Page, test } from "@playwright/test";

const pdfPages = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;

async function stubPrint(page: Page) {
  // A string, because the e2e tsconfig has no DOM types.
  await page.addInitScript("window.print = () => {};");
}

test("a recipe link carries its own preview tags", async ({ request }) => {
  const html = await (await request.get("/recept/appeltaartje")).text();

  expect(html).toContain('<meta property="og:title" content="Appeltaartje"');
  expect(html).toContain("<title>Appeltaartje · Ons receptenboek</title>");
  expect(html).toMatch(
    /<meta property="og:image" content="http:\/\/[^"]+\/icons\/pwa-512x512\.png"/,
  );
  expect(html).toMatch(/<meta property="og:description" content="Desserts · 6-8 personen\. Met /);
});

test("share a recipe link with the servings", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "clipboard permissions are Chromium only");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/recept/appeltaartje?p=12");

  await page.getByRole("button", { name: "Delen" }).click();
  const sheet = page.getByRole("dialog", { name: "Delen" });
  await expect(sheet.getByText(/\/recept\/appeltaartje\?p=12$/)).toBeVisible();
  await sheet.getByRole("button", { name: "Kopieer link" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Link gekopieerd" })).toBeVisible();
  const copied = await page.evaluate<string>("navigator.clipboard.readText()");
  expect(copied).toMatch(/^http:\/\/localhost:\d+\/recept\/appeltaartje\?p=12$/);
});

test("print one recipe on one A4 page without the app around it", async ({ page }, testInfo) => {
  await stubPrint(page);
  await page.goto("/recept/kip-uit-de-oven");
  await page.getByRole("button", { name: "Afdrukken" }).click();
  await page.emulateMedia({ media: "print" });

  const sheet = page.getByRole("region", { name: "Afdrukversie" });
  await expect(sheet.getByRole("heading", { name: "Kip uit de oven" })).toBeVisible();
  await expect(page.locator(".topbar")).toBeHidden();
  await expect(page.getByRole("button", { name: "Afdrukken" })).toBeHidden();
  await testInfo.attach("recipe-print.png", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });

  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  await testInfo.attach("recipe.pdf", { body: pdf, contentType: "application/pdf" });
  expect(pdfPages(pdf)).toBe(1);
});

test("print the whole book with a page per chapter and per recipe", async ({ page }, testInfo) => {
  await stubPrint(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Hele boek afdrukken" }).click();
  await expect(page).toHaveURL(/\/boek$/);
  await expect(page.getByRole("navigation", { name: "Inhoud" })).toBeVisible();
  const recipes = await page.locator(".print-recipe").count();
  expect(recipes).toBe(8);

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Hele boek afdrukken" })).toBeHidden();
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  await testInfo.attach("book.pdf", { body: pdf, contentType: "application/pdf" });

  // Cover, contents, five chapter title pages and one page per recipe.
  expect(pdfPages(pdf)).toBe(2 + 5 + recipes);
});

for (const width of [1280, 1440, 1920]) {
  test(`the recipe actions are visible on a ${width} px desktop`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop only");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/recept/kip-uit-de-oven");

    for (const name of ["Start koken", "Delen", "Afdrukken"]) {
      const action = page.getByRole(name === "Start koken" ? "link" : "button", { name });
      await expect(action).toBeVisible();
      await expect(action).toBeInViewport();
    }
  });
}

test("the print route for one recipe renders one A4 page, as Browser Run sees it", async ({
  page,
}) => {
  await page.goto("/boek?recept=kip-uit-de-oven&p=6");
  await expect(page.locator(".print-recipe")).toHaveCount(1);
  await page.emulateMedia({ media: "print" });

  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });

  expect(pdfPages(pdf)).toBe(1);
});

test("download a recipe as PDF", async ({ page, isMobile }) => {
  test.skip(isMobile, "the mobile project emulates a phone without file sharing");
  await page.route("**/api/pdf/recept/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.7 test" }),
  );
  await page.goto("/recept/kip-uit-de-oven?p=6");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();

  expect((await download).suggestedFilename()).toBe("Kip uit de oven.pdf");
});
