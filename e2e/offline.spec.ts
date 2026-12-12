import { expect, test } from "@playwright/test";

test("every recipe stays readable without a network", async ({ page, context, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-offline", "ready", {
    timeout: 15_000,
  });
  await expect(page.getByRole("status").filter({ hasText: "Offline" })).toHaveCount(0);

  await context.setOffline(true);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Offline$/ })).toBeVisible();

  const titles = await page.locator(".card-title").allTextContents();
  expect(titles).toHaveLength(8);

  for (const title of titles) {
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator(".ingredients li").first()).toBeVisible();
    await page.goBack();
  }

  await page.goto("/recept/appeltaartje?p=4");
  await expect(page.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Voor 4 personen" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("link", { name: "Desserts", exact: true }).click();
  await expect(page).toHaveURL(/\/\?hoofdstuk=desserts$/);
  await expect(page.getByRole("heading", { level: 2, name: "Desserts" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeVisible();
  if (isMobile) {
    // The round back button on the photo; on desktop the top bar takes over.
    await page.getByRole("link", { name: "Terug" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" }),
    ).toBeVisible();
  }
});

test("the app has a web manifest with icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as { display: string; icons: { src: string }[] };
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
});
