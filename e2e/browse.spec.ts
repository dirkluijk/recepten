import { expect, test } from "@playwright/test";

test("browse, search and scale a recipe", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Dranken" }).getByRole("link")).toHaveCount(2);

  await page.getByRole("searchbox").fill("kaneel");
  await expect(page.getByRole("link", { name: "Appeltaartje" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pompoensoep" })).toHaveCount(0);

  await page.getByRole("link", { name: "Appeltaartje" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeVisible();
  await expect(page.getByText("6-8 personen")).toBeVisible();

  await page.getByRole("button", { name: "Meer personen" }).click();
  await expect(page.getByText("9 personen")).toBeVisible();
  await expect(page).toHaveURL(/\?p=9$/);
  await expect(page.locator(".ingredients li", { hasText: "bloem" })).toContainText("255 g");
});

test("filter on a label", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    await page.getByRole("button", { name: "Filters" }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await sheet.getByRole("button", { name: "Alcoholvrij" }).click();
    await sheet.getByRole("button", { name: /Toon 2 recepten/ }).click();
  } else {
    await page.getByRole("complementary").getByRole("button", { name: "Alcoholvrij" }).click();
  }

  await expect(page.getByText("2 van 8")).toBeVisible();
  await expect(page).toHaveURL(/label=alcoholvrij/);
});
