import { expect, type Page, test } from "@playwright/test";

const scrollY = (page: Page) => page.evaluate<number>("window.scrollY");

test("a new page starts at the top and back returns to where you were", async ({ page }) => {
  await page.goto("/");
  const last = page.locator(".card-title").last();
  await last.scrollIntoViewIfNeeded();
  await page.evaluate("window.scrollBy(0, 40)");
  await expect.poll(() => scrollY(page)).toBeGreaterThan(200);
  const listPosition = await scrollY(page);
  const title = (await last.textContent()) ?? "";

  await page.getByRole("link", { name: title, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(0);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" })).toBeVisible();
  await expect.poll(async () => Math.abs((await scrollY(page)) - listPosition)).toBeLessThan(4);

  await page.goForward();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(0);
});

test("changes within a page keep the position", async ({ page }) => {
  await page.goto("/recept/appeltaartje");
  const servings = page.getByRole("button", { name: "Voor 12 personen" });
  await servings.scrollIntoViewIfNeeded();
  await page.evaluate("window.scrollBy(0, 60)");
  const before = await scrollY(page);
  expect(before).toBeGreaterThan(0);

  await servings.click();
  await expect(page).toHaveURL(/\?p=12$/);
  expect(Math.abs((await scrollY(page)) - before)).toBeLessThan(4);
});
