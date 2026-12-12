import { expect, test } from "@playwright/test";

test("every recipe stays readable without a network", async ({ page, context }) => {
  await page.goto("/");
  const status = page.getByRole("status").filter({ hasText: "Offline klaar" });
  await expect(status).toBeVisible({ timeout: 15_000 });
  await expect(status).toContainText("Alle 8 recepten staan klaar voor offline gebruik.");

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
