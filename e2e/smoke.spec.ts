import { expect, test } from "@playwright/test";

test("home page shows the placeholder", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Recepten" })).toBeVisible();
});

test("health endpoint answers", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("unknown routes fall back to the app", async ({ page }) => {
  await page.goto("/some/client/route");
  await expect(page.getByRole("heading", { level: 1, name: "Recepten" })).toBeVisible();
});
